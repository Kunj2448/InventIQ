const Category = require('../models/Category');
const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { buildSort } = require('../utils/queryHelpers');
const { roundMoney } = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { getRequestTenantContext } = require('../utils/tenantAuthorization');
const { toObjectId } = require('../utils/tenantRepository');

async function resolveScopedCompanyId(req) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ allowAutoTestCompany: true }))
  );
}

// Seed default categories if collection is empty
const seedDefaultCategories = async () => {
  const count = await Category.countDocuments();
  if (count === 0) {
    const companyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });
    await Category.insertMany([
      { companyId, categoryName: 'Electronics & Devices', description: 'Gadgets, hardware, and electronic accessories', isActive: true },
      { companyId, categoryName: 'Office & Stationery', description: 'Desk supplies, notebooks, pens, and paper items', isActive: true },
      { companyId, categoryName: 'Beverages & Snacks', description: 'Packaged foods, soft drinks, coffee, and snacks', isActive: true },
      { companyId, categoryName: 'Home & Kitchen', description: 'Appliances, cookware, and household utility items', isActive: true },
    ]);
  }
};

/**
 * @desc    Create a new category
 * @route   POST /api/categories
 * @access  Protected
 */
const createCategory = async (req, res, next) => {
  try {
    const { categoryName, description, isActive } = req.body;

    if (!categoryName || categoryName.trim() === '') {
      return sendError(res, 'Category name is required', 400);
    }

    const trimmedName = categoryName.trim();
    const companyId = await resolveScopedCompanyId(req);

    // Check Case-Insensitive Duplicate Name within company
    const existing = await Category.findOne({
      companyId,
      categoryName: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
    });

    if (existing) {
      return sendError(res, `Category with name '${trimmedName}' already exists`, 400);
    }

    const category = await Category.create({
      companyId,
      categoryName: trimmedName,
      description: description ? description.trim() : '',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });

    return sendSuccess(res, 'Category created successfully', { category: { ...category.toObject(), productCount: 0 } }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all categories with product count, searching, filtering, and pagination
 * @route   GET /api/categories
 * @access  Protected
 */
const getCategories = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10);
    const { search, status, sortBy, sortOrder } = req.query;
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);

    const matchStage = { companyId: companyOid };
    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      matchStage.$or = [{ categoryName: searchRegex }, { description: searchRegex }];
    }
    if (status === 'active') {
      matchStage.isActive = true;
    } else if (status === 'inactive') {
      matchStage.isActive = false;
    }

    const allowedSortFields = ['categoryName', 'productCount', 'activeProductCount', 'createdAt', 'updatedAt'];
    const sortStage = buildSort(sortBy, sortOrder, allowedSortFields, { categoryName: 1, _id: 1 });

    const [agg, catSummaryAgg, prodSummaryAgg] = await Promise.all([
      Category.aggregate([
        { $match: matchStage },
        {
          $lookup: {
            from: 'products',
            localField: '_id',
            foreignField: 'category',
            pipeline: [
              { $match: { companyId: companyOid } },
              {
                $group: {
                  _id: null,
                  productCount: { $sum: 1 },
                  activeProductCount: {
                    $sum: {
                      $cond: [
                        { $and: [{ $eq: ['$isActive', true] }, { $ne: ['$status', 'archived'] }] },
                        1,
                        0,
                      ],
                    },
                  },
                  lowStockCount: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ['$isActive', true] },
                            { $ne: ['$status', 'archived'] },
                            { $gt: ['$stockQuantity', 0] },
                            { $lte: ['$stockQuantity', '$minimumStock'] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  outOfStockCount: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ['$isActive', true] },
                            { $ne: ['$status', 'archived'] },
                            { $eq: ['$stockQuantity', 0] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  inventoryCostValue: {
                    $sum: { $multiply: ['$stockQuantity', '$purchasePrice'] },
                  },
                },
              },
            ],
            as: 'productStats',
          },
        },
        {
          $addFields: {
            productCount: { $ifNull: [{ $arrayElemAt: ['$productStats.productCount', 0] }, 0] },
            activeProductCount: {
              $ifNull: [{ $arrayElemAt: ['$productStats.activeProductCount', 0] }, 0],
            },
            lowStockCount: { $ifNull: [{ $arrayElemAt: ['$productStats.lowStockCount', 0] }, 0] },
            outOfStockCount: {
              $ifNull: [{ $arrayElemAt: ['$productStats.outOfStockCount', 0] }, 0],
            },
            ...(isAdmin
              ? {
                  inventoryCostValue: {
                    $ifNull: [{ $arrayElemAt: ['$productStats.inventoryCostValue', 0] }, 0],
                  },
                }
              : {}),
          },
        },
        { $project: { productStats: 0 } },
        { $sort: sortStage },
        {
          $facet: {
            data: [{ $skip: skip }, { $limit: limit }],
            totalCount: [{ $count: 'total' }],
          },
        },
      ]),
      Category.aggregate([
        { $match: { companyId: companyOid } },
        {
          $group: {
            _id: null,
            totalCategories: { $sum: 1 },
            activeCategories: { $sum: { $cond: ['$isActive', 1, 0] } },
            inactiveCategories: { $sum: { $cond: ['$isActive', 0, 1] } },
          },
        },
      ]),
      Product.aggregate([
        { $match: { companyId: companyOid } },
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            lowStockProducts: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $gt: ['$stockQuantity', 0] },
                      { $lte: ['$stockQuantity', '$minimumStock'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            outOfStockProducts: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $eq: ['$stockQuantity', 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            inventoryCostValue: { $sum: { $multiply: ['$stockQuantity', '$purchasePrice'] } },
          },
        },
      ]),
    ]);

    const paginatedCategories = (agg?.[0]?.data || []).map((c) => ({
      ...c,
      ...(isAdmin ? { inventoryCostValue: roundMoney(c.inventoryCostValue || 0) } : {}),
    }));
    const total = agg?.[0]?.totalCount?.[0]?.total || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    const cs = catSummaryAgg[0] || { totalCategories: 0, activeCategories: 0, inactiveCategories: 0 };
    const ps = prodSummaryAgg[0] || {
      totalProducts: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
      inventoryCostValue: 0,
    };

    return sendSuccess(res, 'Categories fetched successfully', {
      categories: paginatedCategories,
      summary: {
        totalCategories: cs.totalCategories,
        activeCategories: cs.activeCategories,
        inactiveCategories: cs.inactiveCategories,
        totalProducts: ps.totalProducts,
        lowStockProducts: ps.lowStockProducts,
        outOfStockProducts: ps.outOfStockProducts,
        ...(isAdmin ? { inventoryCostValue: roundMoney(ps.inventoryCostValue) } : {}),
      },
      pagination: {
        total,
        page,
        pages: totalPages,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Lightweight bounded category options for dropdowns
 * @route   GET /api/categories/options
 * @access  Protected
 */
const getCategoryOptions = async (req, res, next) => {
  try {
    const { limit } = parsePagination(req.query, 50);
    const { search } = req.query;
    const companyId = await resolveScopedCompanyId(req);
    const query = { companyId, isActive: true };
    if (search && String(search).trim() !== '') {
      query.categoryName = new RegExp(escapeRegex(search), 'i');
    }

    const categories = await Category.find(query)
      .select('_id categoryName')
      .sort({ categoryName: 1 })
      .limit(limit)
      .lean();

    return sendSuccess(res, 'Category options fetched successfully', { categories });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single category by ID
 * @route   GET /api/categories/:id
 * @access  Protected
 */
const getCategoryById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid category ID format', 400);
    }

    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const { page, limit, skip } = parsePagination(req.query, 8);

    const category = await Category.findOne({ _id: id, companyId }).lean();
    if (!category) {
      return sendError(res, 'Category not found', 404);
    }

    const [products, totalProducts, healthAgg] = await Promise.all([
      Product.find({ companyId, category: id })
        .select(isAdmin ? 'productName sku stockQuantity minimumStock unit sellingPrice purchasePrice isActive status' : 'productName sku stockQuantity minimumStock unit sellingPrice isActive status')
        .sort({ productName: 1, _id: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments({ companyId, category: id }),
      Product.aggregate([
        { $match: { companyId: companyOid, category: category._id } },
        {
          $group: {
            _id: null,
            activeProducts: {
              $sum: {
                $cond: [{ $and: [{ $eq: ['$isActive', true] }, { $ne: ['$status', 'archived'] }] }, 1, 0],
              },
            },
            inStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $gt: ['$stockQuantity', '$minimumStock'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            lowStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $gt: ['$stockQuantity', 0] },
                      { $lte: ['$stockQuantity', '$minimumStock'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            outOfStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $eq: ['$stockQuantity', 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            inventoryCostValue: { $sum: { $multiply: ['$stockQuantity', '$purchasePrice'] } },
          },
        },
      ]),
    ]);

    const h = healthAgg[0] || {
      activeProducts: 0,
      inStockCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      inventoryCostValue: 0,
    };
    const totalPages = Math.ceil(totalProducts / limit) || 1;

    return sendSuccess(res, 'Category details fetched successfully', {
      category: {
        ...category,
        productCount: totalProducts,
        health: {
          totalProducts,
          activeProducts: h.activeProducts,
          inStockCount: h.inStockCount,
          lowStockCount: h.lowStockCount,
          outOfStockCount: h.outOfStockCount,
          ...(isAdmin ? { inventoryCostValue: roundMoney(h.inventoryCostValue) } : {}),
        },
      },
      products,
      productsPagination: {
        total: totalProducts,
        page,
        pages: totalPages,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a category
 * @route   PUT /api/categories/:id
 * @access  Protected
 */
const updateCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid category ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);
    const category = await Category.findOne({ _id: id, companyId });
    if (!category) {
      return sendError(res, 'Category not found', 404);
    }

    const { categoryName, description, isActive } = req.body;

    if (categoryName && categoryName.trim() !== category.categoryName) {
      const trimmedName = categoryName.trim();
      const existing = await Category.findOne({
        companyId,
        categoryName: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
        _id: { $ne: id },
      });
      if (existing) {
        return sendError(res, `Category with name '${trimmedName}' already exists`, 400);
      }
      category.categoryName = trimmedName;
    }

    if (description !== undefined) category.description = description.trim();
    if (isActive !== undefined) category.isActive = Boolean(isActive);

    await category.save();
    const productCount = await Product.countDocuments({ companyId, category: id });

    return sendSuccess(res, 'Category updated successfully', {
      category: { ...category.toObject(), productCount },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a category (Protected: Block deletion if products assigned!)
 * @route   DELETE /api/categories/:id
 * @access  Protected
 */
const deleteCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid category ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);

    // Business Rule: Check if products are currently assigned to this category
    const productCount = await Product.countDocuments({ companyId, category: id });
    if (productCount > 0) {
      return sendError(
        res,
        `Cannot delete category because ${productCount} product(s) are currently assigned to it. Please reassign or delete those products first.`,
        400
      );
    }

    const category = await Category.findOneAndDelete({ _id: id, companyId });
    if (!category) {
      return sendError(res, 'Category not found', 404);
    }

    return sendSuccess(res, 'Category deleted successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCategory,
  getCategories,
  getCategoryOptions,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
