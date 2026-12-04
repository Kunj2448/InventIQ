const crypto = require('crypto');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const InventoryLog = require('../models/InventoryLog');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { buildSort } = require('../utils/queryHelpers');
const { runInTransaction } = require('../utils/transaction');
const {
  validateQuantityForUnit,
  adjustProductStock,
  syncLowStockNotification,
  recordActivity,
} = require('../services/inventoryService');

/**
 * @desc    Create a new product (with opening-stock InventoryLog inside transaction)
 * @route   POST /api/products
 * @access  Protected (Admin)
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
      status,
    } = req.body;

    if (!productName || !sku || !category || !supplier || purchasePrice === undefined || sellingPrice === undefined) {
      return sendError(res, 'Please provide all required product fields', 400);
    }

    if (Number(purchasePrice) < 0 || Number(sellingPrice) < 0) {
      return sendError(res, 'Prices cannot be negative', 400);
    }

    const initialStock = stockQuantity !== undefined ? Number(stockQuantity) : 0;
    if (!Number.isFinite(initialStock) || initialStock < 0) {
      return sendError(res, 'Initial stock quantity cannot be negative', 400);
    }
    if (initialStock > 0) {
      validateQuantityForUnit(initialStock, unit || 'pcs', productName);
    }

    const [catExists, supExists] = await Promise.all([
      Category.findById(category).lean(),
      Supplier.findById(supplier).lean(),
    ]);
    if (!catExists) return sendError(res, 'Referenced category does not exist', 404);
    if (!supExists) return sendError(res, 'Referenced supplier does not exist', 404);

    const existingSku = await Product.findOne({ sku: sku.toUpperCase().trim() }).lean();
    if (existingSku) {
      return sendError(res, `Product with SKU '${sku.toUpperCase()}' already exists`, 409);
    }

    if (barcode && barcode.trim() !== '') {
      const existingBarcode = await Product.findOne({ barcode: barcode.trim() }).lean();
      if (existingBarcode) {
        return sendError(res, `Product with barcode '${barcode.trim()}' already exists`, 409);
      }
    }

    const resolvedActive = status ? status === 'active' : isActive !== undefined ? Boolean(isActive) : true;
    const resolvedStatus = resolvedActive ? 'active' : 'archived';

    const createdId = await runInTransaction(async (session) => {
      const [newProduct] = await Product.create(
        [
          {
            productName: productName.trim(),
            sku: sku.toUpperCase().trim(),
            barcode: barcode ? barcode.trim() : undefined,
            category,
            supplier,
            purchasePrice: Number(purchasePrice),
            sellingPrice: Number(sellingPrice),
            stockQuantity: initialStock,
            minimumStock: minimumStock !== undefined ? Number(minimumStock) : 5,
            unit: unit || 'pcs',
            image: image || '',
            description: description ? description.trim() : '',
            isActive: resolvedActive,
            status: resolvedStatus,
          },
        ],
        { session }
      );

      if (initialStock > 0) {
        await InventoryLog.create(
          [
            {
              product: newProduct._id,
              productNameSnapshot: newProduct.productName,
              skuSnapshot: newProduct.sku,
              type: 'opening_stock',
              quantityChange: initialStock,
              previousStock: 0,
              newStock: initialStock,
              referenceType: 'OpeningBalance',
              referenceId: newProduct.sku,
              referenceObjectId: newProduct._id,
              operationId: `opening_stock:${newProduct._id}`,
              reason: 'Initial product opening stock',
              performedBy: req.user._id,
            },
          ],
          { session }
        );
      }

      await syncLowStockNotification({
        product: newProduct,
        performedBy: req.user._id,
        session,
      });

      await recordActivity({
        user: req.user._id,
        userId: req.user._id,
        action: 'PRODUCT_CREATED',
        module: 'products',
        description: `Created catalog product '${newProduct.productName}' (SKU: ${newProduct.sku})`,
        ipAddress: req.ip || '',
        session,
      });

      return newProduct._id;
    });

    const populatedProduct = await Product.findById(createdId)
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
    const { page, limit, skip } = parsePagination(req.query, 10);
    const { search, category, supplier, status, forSale, includeArchived, sortBy, sortOrder } = req.query;

    const query = {};

    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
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

    if (forSale === 'true' || status === 'active') {
      query.isActive = true;
      query.status = { $ne: 'archived' };
    } else if (status === 'inactive' || status === 'archived') {
      query.$or = [{ isActive: false }, { status: 'archived' }];
    } else if (status === 'in_stock') {
      query.isActive = true;
      query.status = { $ne: 'archived' };
      query.$expr = { $gt: ['$stockQuantity', '$minimumStock'] };
    } else if (status === 'low_stock') {
      query.isActive = true;
      query.status = { $ne: 'archived' };
      query.$expr = {
        $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', '$minimumStock'] }],
      };
    } else if (status === 'out_of_stock') {
      query.isActive = true;
      query.status = { $ne: 'archived' };
      query.stockQuantity = 0;
    } else if (includeArchived === 'false') {
      query.status = { $ne: 'archived' };
    }

    const isAdmin = req.user?.role === 'admin';
    const allowedSortFields = isAdmin
      ? ['productName', 'sku', 'stockQuantity', 'sellingPrice', 'purchasePrice', 'createdAt', 'updatedAt']
      : ['productName', 'sku', 'stockQuantity', 'sellingPrice', 'createdAt', 'updatedAt'];
    const sort = buildSort(sortBy, sortOrder, allowedSortFields, { createdAt: -1, _id: -1 });
    const projection = isAdmin ? '' : '-purchasePrice';

    const [products, total] = await Promise.all([
      Product.find(query)
        .select(projection)
        .populate('category', 'categoryName description')
        .populate('supplier', 'supplierName contactPerson phone email')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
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

    const isAdmin = req.user?.role === 'admin';
    const product = await Product.findById(id)
      .select(isAdmin ? '' : '-purchasePrice')
      .populate('category', 'categoryName description')
      .populate('supplier', 'supplierName contactPerson phone email address')
      .lean();

    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

    return sendSuccess(res, 'Product details fetched successfully', { product });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a product (any stock change is routed through InventoryLog inside a transaction)
 * @route   PUT /api/products/:id
 * @access  Protected (Admin)
 */
const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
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
      status,
    } = req.body;

    if (category) {
      const catExists = await Category.findById(category).lean();
      if (!catExists) return sendError(res, 'Referenced category does not exist', 404);
    }
    if (supplier) {
      const supExists = await Supplier.findById(supplier).lean();
      if (!supExists) return sendError(res, 'Referenced supplier does not exist', 404);
    }

    await runInTransaction(async (session) => {
      const product = await Product.findById(id).session(session);
      if (!product) {
        const err = new Error('Product not found');
        err.statusCode = 404;
        throw err;
      }

      const finalPurchasePrice = purchasePrice !== undefined ? Number(purchasePrice) : product.purchasePrice;
      const finalSellingPrice = sellingPrice !== undefined ? Number(sellingPrice) : product.sellingPrice;

      if (finalPurchasePrice < 0 || finalSellingPrice < 0) {
        const err = new Error('Prices cannot be negative');
        err.statusCode = 400;
        throw err;
      }

      if (sku && sku.toUpperCase().trim() !== product.sku) {
        const existingSku = await Product.findOne({ sku: sku.toUpperCase().trim(), _id: { $ne: id } }).session(session);
        if (existingSku) {
          const err = new Error(`Product with SKU '${sku.toUpperCase()}' already exists`);
          err.statusCode = 409;
          throw err;
        }
        product.sku = sku.toUpperCase().trim();
      }

      if (barcode !== undefined && barcode.trim() !== (product.barcode || '')) {
        if (barcode.trim() !== '') {
          const existingBarcode = await Product.findOne({ barcode: barcode.trim(), _id: { $ne: id } }).session(session);
          if (existingBarcode) {
            const err = new Error(`Product with barcode '${barcode.trim()}' already exists`);
            err.statusCode = 409;
            throw err;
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
      if (minimumStock !== undefined) product.minimumStock = Number(minimumStock);
      if (unit) product.unit = unit;
      if (image !== undefined) product.image = image;
      if (description !== undefined) product.description = description.trim();
      if (status && ['active', 'archived'].includes(status)) {
        product.status = status;
        product.isActive = status === 'active';
      } else if (isActive !== undefined) {
        product.isActive = Boolean(isActive);
        product.status = product.isActive ? 'active' : 'archived';
      }

      await product.save({ session });

      // Route any stockQuantity change through the audited InventoryLog ledger
      if (stockQuantity !== undefined) {
        const targetStock = Number(stockQuantity);
        if (!Number.isFinite(targetStock) || targetStock < 0) {
          const err = new Error('Stock quantity cannot be negative');
          err.statusCode = 400;
          throw err;
        }
        const delta = targetStock - product.stockQuantity;
        if (delta !== 0) {
          if (delta > 0) {
            validateQuantityForUnit(delta, product.unit, product.productName);
          }
          const { product: updatedProd } = await adjustProductStock({
            productId: product._id,
            delta,
            movementType: 'manual_adjustment',
            referenceType: 'Manual',
            referenceId: product.sku,
            referenceObjectId: product._id,
            operationId: `manual_edit:${product._id}:${crypto.randomUUID()}`,
            reason: 'Manual stock adjustment via product update',
            performedBy: req.user._id,
            session,
          });
          await syncLowStockNotification({
            product: updatedProd,
            performedBy: req.user._id,
            session,
          });
        }
      }

      await recordActivity({
        userId: req.user._id,
        action: 'PRODUCT_UPDATED',
        module: 'products',
        description: `Updated product '${product.productName}' (SKU: ${product.sku})`,
        ipAddress: req.ip || '',
        session,
      });
    });

    const updatedProduct = await Product.findById(id)
      .populate('category', 'categoryName description')
      .populate('supplier', 'supplierName contactPerson phone email');

    return sendSuccess(res, 'Product updated successfully', { product: updatedProduct });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Explicitly adjust product stock with reason & InventoryLog audit entry
 * @route   POST /api/products/:id/adjust-stock
 * @access  Protected (Admin)
 */
const adjustProductStockEndpoint = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const { quantityChange, reason } = req.body;

    const result = await runInTransaction(async (session) => {
      const existing = await Product.findById(id).session(session).lean();
      if (!existing) {
        const err = new Error('Product not found');
        err.statusCode = 404;
        throw err;
      }

      validateQuantityForUnit(Math.abs(quantityChange), existing.unit, existing.productName);

      const adjusted = await adjustProductStock({
        productId: id,
        delta: quantityChange,
        movementType: 'manual_adjustment',
        referenceType: 'Manual',
        referenceId: existing.sku,
        referenceObjectId: existing._id,
        operationId: `manual_adjust:${id}:${crypto.randomUUID()}`,
        reason,
        performedBy: req.user._id,
        session,
      });

      await syncLowStockNotification({
        product: adjusted.product,
        performedBy: req.user._id,
        session,
      });

      await recordActivity({
        userId: req.user._id,
        action: 'STOCK_ADJUSTED',
        module: 'products',
        description: `Adjusted stock for '${existing.productName}' by ${quantityChange} (${reason})`,
        ipAddress: req.ip || '',
        session,
      });

      return adjusted;
    });

    return sendSuccess(res, 'Product stock adjusted successfully', {
      product: result.product,
      previousStock: result.previousStock,
      newStock: result.newStock,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Archive a product (preserves historical references and stock valuation)
 * @route   PATCH /api/products/:id/archive
 * @access  Protected (Admin)
 */
const archiveProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const { forceArchiveWithStock } = req.body || {};

    const archived = await runInTransaction(async (session) => {
      const product = await Product.findById(id).session(session);
      if (!product) {
        const err = new Error('Product not found');
        err.statusCode = 404;
        throw err;
      }

      if (product.status === 'archived') {
        const err = new Error('Product is already archived.');
        err.statusCode = 400;
        throw err;
      }

      if (product.stockQuantity > 0 && !forceArchiveWithStock) {
        const err = new Error(
          `Product '${product.productName}' still has ${product.stockQuantity} ${product.unit} in stock. Confirm archiving with remaining stock or adjust stock to 0 first.`
        );
        err.statusCode = 409;
        throw err;
      }

      product.status = 'archived';
      product.isActive = false;
      product.archivedAt = new Date();
      product.archivedBy = req.user._id;
      await product.save({ session });

      await recordActivity({
        userId: req.user._id,
        action: 'PRODUCT_ARCHIVED',
        module: 'products',
        description: `Archived product '${product.productName}' (SKU: ${product.sku}, remaining stock: ${product.stockQuantity})`,
        ipAddress: req.ip || '',
        session,
      });

      return product;
    });

    return sendSuccess(res, 'Product archived successfully', { product: archived });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a product (blocked if referenced by sales, purchases, or inventory ledger)
 * @route   DELETE /api/products/:id
 * @access  Protected (Admin)
 */
const deleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const [saleRef, purchaseRef, ledgerRef] = await Promise.all([
      Sale.exists({ 'items.product': id }),
      Purchase.exists({ 'items.product': id }),
      InventoryLog.exists({ product: id }),
    ]);

    if (saleRef || purchaseRef || ledgerRef) {
      return sendError(
        res,
        'Cannot permanently delete product referenced by historical sales, purchases, or inventory ledger. Archive the product instead.',
        409
      );
    }

    const product = await Product.findByIdAndDelete(id);
    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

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
  adjustProductStockEndpoint,
  archiveProduct,
  deleteProduct,
};
