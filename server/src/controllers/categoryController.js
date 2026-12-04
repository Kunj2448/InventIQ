const Category = require('../models/Category');
const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');

// Seed default categories if collection is empty
const seedDefaultCategories = async () => {
  const count = await Category.countDocuments();
  if (count === 0) {
    await Category.insertMany([
      { categoryName: 'Electronics & Devices', description: 'Gadgets, hardware, and electronic accessories', isActive: true },
      { categoryName: 'Office & Stationery', description: 'Desk supplies, notebooks, pens, and paper items', isActive: true },
      { categoryName: 'Beverages & Snacks', description: 'Packaged foods, soft drinks, coffee, and snacks', isActive: true },
      { categoryName: 'Home & Kitchen', description: 'Appliances, cookware, and household utility items', isActive: true },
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

    // Check Case-Insensitive Duplicate Name
    const existing = await Category.findOne({
      categoryName: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
    });

    if (existing) {
      return sendError(res, `Category with name '${trimmedName}' already exists`, 400);
    }

    const category = await Category.create({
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

    const matchStage = {};
    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      matchStage.$or = [{ categoryName: searchRegex }, { description: searchRegex }];
    }
    if (status === 'active') {
      matchStage.isActive = true;
    } else if (status === 'inactive') {
      matchStage.isActive = false;
    }

    const order = sortOrder === 'asc' ? 1 : -1;
    let sortStage = { categoryName: 1, _id: 1 };
    if (sortBy === 'productCount') {
      sortStage = { productCount: order, categoryName: 1, _id: 1 };
    } else if (sortBy === 'categoryName') {
      sortStage = { categoryName: order, _id: order };
    } else if (sortBy === 'createdAt') {
      sortStage = { createdAt: order, _id: order };
    }

    const [agg] = await Category.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: 'category',
          pipeline: [{ $count: 'count' }],
          as: 'productStats',
        },
      },
      {
        $addFields: {
          productCount: { $ifNull: [{ $arrayElemAt: ['$productStats.count', 0] }, 0] },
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
    ]);

    const paginatedCategories = agg?.data || [];
    const total = agg?.totalCount?.[0]?.total || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Categories fetched successfully', {
      categories: paginatedCategories,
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
    const query = { isActive: true };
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

    const category = await Category.findById(id);
    if (!category) {
      return sendError(res, 'Category not found', 404);
    }

    const productCount = await Product.countDocuments({ category: id });

    return sendSuccess(res, 'Category details fetched successfully', {
      category: { ...category.toObject(), productCount },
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

    const category = await Category.findById(id);
    if (!category) {
      return sendError(res, 'Category not found', 404);
    }

    const { categoryName, description, isActive } = req.body;

    if (categoryName && categoryName.trim() !== category.categoryName) {
      const trimmedName = categoryName.trim();
      const existing = await Category.findOne({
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
    const productCount = await Product.countDocuments({ category: id });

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

    // Business Rule: Check if products are currently assigned to this category
    const productCount = await Product.countDocuments({ category: id });
    if (productCount > 0) {
      return sendError(
        res,
        `Cannot delete category because ${productCount} product(s) are currently assigned to it. Please reassign or delete those products first.`,
        400
      );
    }

    const category = await Category.findByIdAndDelete(id);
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
