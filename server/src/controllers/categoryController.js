const Category = require('../models/Category');
const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');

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
      categoryName: { $regex: new RegExp(`^${trimmedName}$`, 'i') },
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
    await seedDefaultCategories();

    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const { search, status, sortBy, sortOrder } = req.query;

    const query = {};

    // Search Filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [{ categoryName: searchRegex }, { description: searchRegex }];
    }

    // Status Filter
    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'inactive') {
      query.isActive = false;
    }

    // Execute query
    const [categories, total] = await Promise.all([
      Category.find(query).sort({ categoryName: 1 }),
      Category.countDocuments(query),
    ]);

    // Attach Product Counts to each Category
    const categoryIds = categories.map((cat) => cat._id);
    const productCounts = await Product.aggregate([
      { $match: { category: { $in: categoryIds } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);

    const countMap = {};
    productCounts.forEach((item) => {
      countMap[item._id.toString()] = item.count;
    });

    let categoriesWithCounts = categories.map((cat) => ({
      ...cat.toObject(),
      productCount: countMap[cat._id.toString()] || 0,
    }));

    // In-memory Sorting (for productCount support)
    if (sortBy === 'productCount') {
      categoriesWithCounts.sort((a, b) => {
        return sortOrder === 'asc' ? a.productCount - b.productCount : b.productCount - a.productCount;
      });
    } else if (sortBy === 'categoryName') {
      categoriesWithCounts.sort((a, b) => {
        return sortOrder === 'asc'
          ? a.categoryName.localeCompare(b.categoryName)
          : b.categoryName.localeCompare(a.categoryName);
      });
    } else if (sortBy === 'createdAt') {
      categoriesWithCounts.sort((a, b) => {
        return sortOrder === 'asc'
          ? new Date(a.createdAt) - new Date(b.createdAt)
          : new Date(b.createdAt) - new Date(a.createdAt);
      });
    }

    // Apply Pagination slicing
    const paginatedCategories = categoriesWithCounts.slice(skip, skip + limit);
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
        categoryName: { $regex: new RegExp(`^${trimmedName}$`, 'i') },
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
  getCategoryById,
  updateCategory,
  deleteCategory,
};
