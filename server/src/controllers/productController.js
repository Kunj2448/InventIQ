const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { createNotification, createActivityLog } = require('../utils/logger');

/**
 * @desc    Create a new product
 * @route   POST /api/products
 * @access  Protected (Admin / Staff)
 */
const createProduct = async (req, res, next) => {
  try {
    const {
      productName,
      sku,
      barcode,
      category,
      supplier,
      purchasePrice,
      sellingPrice,
      stockQuantity,
      minimumStock,
      unit,
      image,
      description,
      isActive,
    } = req.body;

    if (!productName || !sku || !category || !supplier || purchasePrice === undefined || sellingPrice === undefined) {
      return sendError(
        res,
        'Please provide productName, sku, category, supplier, purchasePrice, and sellingPrice',
        400
      );
    }

    if (Number(sellingPrice) < Number(purchasePrice)) {
      return sendError(res, 'Selling price cannot be lower than purchase price', 400);
    }

    if (stockQuantity !== undefined && Number(stockQuantity) < 0) {
      return sendError(res, 'Stock quantity cannot be negative', 400);
    }

    const existingSku = await Product.findOne({ sku: sku.toUpperCase().trim() });
    if (existingSku) {
      return sendError(res, `Product with SKU '${sku.toUpperCase()}' already exists`, 400);
    }

    if (barcode && barcode.trim() !== '') {
      const existingBarcode = await Product.findOne({ barcode: barcode.trim() });
      if (existingBarcode) {
        return sendError(res, `Product with barcode '${barcode.trim()}' already exists`, 400);
      }
    }

    const newProduct = await Product.create({
      productName: productName.trim(),
      sku: sku.toUpperCase().trim(),
      barcode: barcode ? barcode.trim() : undefined,
      category,
      supplier,
      purchasePrice: Number(purchasePrice),
      sellingPrice: Number(sellingPrice),
      stockQuantity: stockQuantity !== undefined ? Number(stockQuantity) : 0,
      minimumStock: minimumStock !== undefined ? Number(minimumStock) : 5,
      unit: unit || 'pcs',
      image: image || '',
      description: description ? description.trim() : '',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });

    // Central Logger
    await createActivityLog({
      user: req.user._id,
      action: 'PRODUCT_CREATED',
      module: 'products',
      description: `Created new catalog product '${newProduct.productName}' (SKU: ${newProduct.sku})`,
    });

    // Check Stock Level Alerts
    if (newProduct.stockQuantity === 0) {
      await createNotification({
        title: 'Out of Stock Alert',
        message: `Product '${newProduct.productName}' (SKU: ${newProduct.sku}) was added with 0 stock!`,
        type: 'error',
        priority: 'high',
        module: 'products',
        createdBy: req.user._id,
      });
    } else if (newProduct.stockQuantity <= newProduct.minimumStock) {
      await createNotification({
        title: 'Low Stock Warning',
        message: `Product '${newProduct.productName}' has low stock (${newProduct.stockQuantity} ${newProduct.unit} left).`,
        type: 'warning',
        priority: 'medium',
        module: 'products',
        createdBy: req.user._id,
      });
    }

    const populatedProduct = await Product.findById(newProduct._id)
      .populate('category', 'categoryName description')
      .populate('supplier', 'supplierName contactPerson phone email');

    return sendSuccess(res, 'Product created successfully', { product: populatedProduct }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all products with searching, filtering, sorting & pagination
 * @route   GET /api/products
 * @access  Protected
 */
const getProducts = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const { search, category, supplier, status, sortBy, sortOrder } = req.query;

    const query = {};

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { productName: searchRegex },
        { sku: searchRegex },
        { barcode: searchRegex },
        { description: searchRegex },
      ];
    }

    if (category && category !== 'all' && category.match(/^[0-9a-fA-F]{24}$/)) {
      query.category = category;
    }

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }

    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'inactive') {
      query.isActive = false;
    } else if (status === 'low_stock') {
      query.$expr = { $lte: ['$stockQuantity', '$minimumStock'] };
    }

    let sort = { createdAt: -1 };
    if (sortBy) {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (['productName', 'sku', 'stockQuantity', 'sellingPrice', 'purchasePrice', 'createdAt'].includes(sortBy)) {
        sort = { [sortBy]: order };
      }
    }

    const [products, total] = await Promise.all([
      Product.find(query)
        .populate('category', 'categoryName description')
        .populate('supplier', 'supplierName contactPerson phone email')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Product.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Products fetched successfully', {
      products,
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
 * @desc    Get single product details by ID
 * @route   GET /api/products/:id
 * @access  Protected
 */
const getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const product = await Product.findById(id)
      .populate('category', 'categoryName description')
      .populate('supplier', 'supplierName contactPerson phone email');

    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

    return sendSuccess(res, 'Product details fetched successfully', { product });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an existing product
 * @route   PUT /api/products/:id
 * @access  Protected
 */
const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const product = await Product.findById(id);
    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

    const {
      productName,
      sku,
      barcode,
      category,
      supplier,
      purchasePrice,
      sellingPrice,
      stockQuantity,
      minimumStock,
      unit,
      image,
      description,
      isActive,
    } = req.body;

    const finalPurchasePrice = purchasePrice !== undefined ? Number(purchasePrice) : product.purchasePrice;
    const finalSellingPrice = sellingPrice !== undefined ? Number(sellingPrice) : product.sellingPrice;

    if (finalSellingPrice < finalPurchasePrice) {
      return sendError(res, 'Selling price cannot be lower than purchase price', 400);
    }

    if (stockQuantity !== undefined && Number(stockQuantity) < 0) {
      return sendError(res, 'Stock quantity cannot be negative', 400);
    }

    if (sku && sku.toUpperCase().trim() !== product.sku) {
      const existingSku = await Product.findOne({ sku: sku.toUpperCase().trim(), _id: { $ne: id } });
      if (existingSku) {
        return sendError(res, `Product with SKU '${sku.toUpperCase()}' already exists`, 400);
      }
      product.sku = sku.toUpperCase().trim();
    }

    if (barcode !== undefined && barcode.trim() !== product.barcode) {
      if (barcode.trim() !== '') {
        const existingBarcode = await Product.findOne({ barcode: barcode.trim(), _id: { $ne: id } });
        if (existingBarcode) {
          return sendError(res, `Product with barcode '${barcode.trim()}' already exists`, 400);
        }
        product.barcode = barcode.trim();
      } else {
        product.barcode = undefined;
      }
    }

    if (productName) product.productName = productName.trim();
    if (category) product.category = category;
    if (supplier) product.supplier = supplier;
    if (purchasePrice !== undefined) product.purchasePrice = Number(purchasePrice);
    if (sellingPrice !== undefined) product.sellingPrice = Number(sellingPrice);
    if (stockQuantity !== undefined) product.stockQuantity = Number(stockQuantity);
    if (minimumStock !== undefined) product.minimumStock = Number(minimumStock);
    if (unit) product.unit = unit;
    if (image !== undefined) product.image = image;
    if (description !== undefined) product.description = description.trim();
    if (isActive !== undefined) product.isActive = Boolean(isActive);

    await product.save();

    // Central Logger
    await createActivityLog({
      user: req.user._id,
      action: 'PRODUCT_UPDATED',
      module: 'products',
      description: `Updated product details for '${product.productName}' (SKU: ${product.sku})`,
    });

    // Check Stock Level Alerts
    if (product.stockQuantity === 0) {
      await createNotification({
        title: 'Out of Stock Alert',
        message: `Product '${product.productName}' (SKU: ${product.sku}) is now OUT OF STOCK!`,
        type: 'error',
        priority: 'high',
        module: 'products',
        createdBy: req.user._id,
      });
    } else if (product.stockQuantity <= product.minimumStock) {
      await createNotification({
        title: 'Low Stock Warning',
        message: `Product '${product.productName}' is running low on stock (${product.stockQuantity} ${product.unit} left).`,
        type: 'warning',
        priority: 'medium',
        module: 'products',
        createdBy: req.user._id,
      });
    }

    const updatedProduct = await Product.findById(id)
      .populate('category', 'categoryName description')
      .populate('supplier', 'supplierName contactPerson phone email');

    return sendSuccess(res, 'Product updated successfully', { product: updatedProduct });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a product
 * @route   DELETE /api/products/:id
 * @access  Protected (Admin / Staff)
 */
const deleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const product = await Product.findByIdAndDelete(id);

    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

    // Central Logger
    await createActivityLog({
      user: req.user._id,
      action: 'PRODUCT_DELETED',
      module: 'products',
      description: `Deleted product '${product.productName}' (SKU: ${product.sku})`,
    });

    return sendSuccess(res, 'Product deleted successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
