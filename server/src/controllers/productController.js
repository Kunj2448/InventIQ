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
const { roundMoney } = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { getRequestTenantContext } = require('../utils/tenantAuthorization');
const { toObjectId } = require('../utils/tenantRepository');

async function resolveScopedCompanyId(req, session = null) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ session, allowAutoTestCompany: true }))
  );
}

const ALLOWED_UNITS = new Set(['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'pack', 'unit', 'meter', 'other']);

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function buildProductQuery(queryParams = {}, isAdmin = false) {
  const {
    search,
    category,
    supplier,
    status,
    forSale,
    includeArchived,
    unit,
    minPrice,
    maxPrice,
    minStock,
    maxStock,
  } = queryParams;

  const query = {};
  const andClauses = [];

  if (search && String(search).trim() !== '') {
    const searchRegex = new RegExp(escapeRegex(search), 'i');
    andClauses.push({
      $or: [
        { productName: searchRegex },
        { sku: searchRegex },
        { barcode: searchRegex },
        { description: searchRegex },
      ],
    });
  }

  if (category && category !== 'all' && String(category).match(/^[0-9a-fA-F]{24}$/)) {
    query.category = category;
  }

  if (isAdmin && supplier && supplier !== 'all' && String(supplier).match(/^[0-9a-fA-F]{24}$/)) {
    query.supplier = supplier;
  }

  if (unit && unit !== 'all' && ALLOWED_UNITS.has(String(unit).toLowerCase())) {
    query.unit = String(unit).toLowerCase();
  }

  const parsedMinPrice = minPrice !== undefined && minPrice !== '' ? Number(minPrice) : null;
  const parsedMaxPrice = maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;
  if (
    (parsedMinPrice !== null && Number.isFinite(parsedMinPrice) && parsedMinPrice >= 0) ||
    (parsedMaxPrice !== null && Number.isFinite(parsedMaxPrice) && parsedMaxPrice >= 0)
  ) {
    query.sellingPrice = {};
    if (parsedMinPrice !== null && Number.isFinite(parsedMinPrice) && parsedMinPrice >= 0) {
      query.sellingPrice.$gte = parsedMinPrice;
    }
    if (parsedMaxPrice !== null && Number.isFinite(parsedMaxPrice) && parsedMaxPrice >= 0) {
      query.sellingPrice.$lte = parsedMaxPrice;
    }
  }

  const parsedMinStock = minStock !== undefined && minStock !== '' ? Number(minStock) : null;
  const parsedMaxStock = maxStock !== undefined && maxStock !== '' ? Number(maxStock) : null;
  if (
    (parsedMinStock !== null && Number.isFinite(parsedMinStock) && parsedMinStock >= 0) ||
    (parsedMaxStock !== null && Number.isFinite(parsedMaxStock) && parsedMaxStock >= 0)
  ) {
    query.stockQuantity = {};
    if (parsedMinStock !== null && Number.isFinite(parsedMinStock) && parsedMinStock >= 0) {
      query.stockQuantity.$gte = parsedMinStock;
    }
    if (parsedMaxStock !== null && Number.isFinite(parsedMaxStock) && parsedMaxStock >= 0) {
      query.stockQuantity.$lte = parsedMaxStock;
    }
  }

  if (forSale === 'true' || status === 'active' || (!isAdmin && (status === 'inactive' || status === 'archived'))) {
    query.isActive = true;
    query.status = { $ne: 'archived' };
  } else if (status === 'inactive' || status === 'archived') {
    andClauses.push({ $or: [{ isActive: false }, { status: 'archived' }] });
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

  if (andClauses.length > 0) {
    query.$and = andClauses;
  }

  return query;
}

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

    const companyId = await resolveScopedCompanyId(req);

    const [catExists, supExists] = await Promise.all([
      Category.findOne({ _id: category, companyId }).lean(),
      Supplier.findOne({ _id: supplier, companyId }).lean(),
    ]);
    if (!catExists) {
      if (await Category.exists({ _id: category })) {
        return sendError(res, 'Referenced category belongs to another company', 403);
      }
      return sendError(res, 'Referenced category does not exist', 404);
    }
    if (!supExists) {
      if (await Supplier.exists({ _id: supplier })) {
        return sendError(res, 'Referenced supplier belongs to another company', 403);
      }
      return sendError(res, 'Referenced supplier does not exist', 404);
    }

    const existingSku = await Product.findOne({ companyId, sku: sku.toUpperCase().trim() }).lean();
    if (existingSku) {
      return sendError(res, `Product with SKU '${sku.toUpperCase()}' already exists`, 409);
    }

    if (barcode && barcode.trim() !== '') {
      const existingBarcode = await Product.findOne({ companyId, barcode: barcode.trim() }).lean();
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
            companyId,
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
              companyId,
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
        companyId,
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

    const populatedProduct = await Product.findOne({ _id: createdId, companyId })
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
    const { sortBy, sortOrder } = req.query;

    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const query = { ...buildProductQuery(req.query, isAdmin), companyId: companyOid };
    const allowedSortFields = isAdmin
      ? ['productName', 'sku', 'stockQuantity', 'sellingPrice', 'purchasePrice', 'createdAt', 'updatedAt']
      : ['productName', 'sku', 'stockQuantity', 'sellingPrice', 'createdAt', 'updatedAt'];
    const sort = buildSort(sortBy, sortOrder, allowedSortFields, { createdAt: -1, _id: -1 });
    const projection = isAdmin ? '' : '-purchasePrice';

    const [products, total, summaryAgg] = await Promise.all([
      Product.find(query)
        .select(projection)
        .populate('category', 'categoryName description')
        .populate('supplier', isAdmin ? 'supplierName contactPerson phone email' : 'supplierName')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(query),
      Product.aggregate([
        { $match: { companyId: companyOid } },
        {
          $group: {
            _id: null,
            activeCount: {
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
            archivedCount: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$isActive', false] }, { $eq: ['$status', 'archived'] }] }, 1, 0],
              },
            },
            inventoryCostValue: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $and: [{ $eq: ['$isActive', true] }, { $ne: ['$status', 'archived'] }] },
                      { $gt: ['$stockQuantity', 0] },
                    ],
                  },
                  { $multiply: ['$stockQuantity', '$purchasePrice'] },
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const s = summaryAgg[0] || {
      activeCount: 0,
      inStockCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      archivedCount: 0,
      inventoryCostValue: 0,
    };

    const summary = {
      activeCount: s.activeCount,
      inStockCount: s.inStockCount,
      lowStockCount: s.lowStockCount,
      outOfStockCount: s.outOfStockCount,
      archivedCount: s.archivedCount,
      ...(isAdmin ? { inventoryCostValue: roundMoney(s.inventoryCostValue) } : {}),
    };

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Products fetched successfully', {
      products,
      summary,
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

    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const [product, recentMovements] = await Promise.all([
      Product.findOne({ _id: id, companyId })
        .select(isAdmin ? '' : '-purchasePrice')
        .populate('category', 'categoryName description')
        .populate('supplier', isAdmin ? 'supplierName contactPerson phone email address' : 'supplierName')
        .lean(),
      isAdmin
        ? InventoryLog.find({ product: id, companyId })
          .select('type quantityChange previousStock newStock referenceType referenceId reason createdAt performedBy')
          .populate('performedBy', 'fullName')
          .sort({ createdAt: -1, _id: -1 })
          .limit(8)
          .lean()
        : Promise.resolve(undefined),
    ]);

    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

    return sendSuccess(res, 'Product details fetched successfully', {
      product,
      ...(isAdmin ? { recentMovements } : {}),
    });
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

    const companyId = await resolveScopedCompanyId(req);

    if (category) {
      const catExists = await Category.findOne({ _id: category, companyId }).lean();
      if (!catExists) {
        if (await Category.exists({ _id: category })) {
          return sendError(res, 'Referenced category belongs to another company', 403);
        }
        return sendError(res, 'Referenced category does not exist', 404);
      }
    }
    if (supplier) {
      const supExists = await Supplier.findOne({ _id: supplier, companyId }).lean();
      if (!supExists) {
        if (await Supplier.exists({ _id: supplier })) {
          return sendError(res, 'Referenced supplier belongs to another company', 403);
        }
        return sendError(res, 'Referenced supplier does not exist', 404);
      }
    }

    await runInTransaction(async (session) => {
      const product = await Product.findOne({ _id: id, companyId }).session(session);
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
        const existingSku = await Product.findOne({
          companyId,
          sku: sku.toUpperCase().trim(),
          _id: { $ne: id },
        }).session(session);
        if (existingSku) {
          const err = new Error(`Product with SKU '${sku.toUpperCase()}' already exists`);
          err.statusCode = 409;
          throw err;
        }
        product.sku = sku.toUpperCase().trim();
      }

      if (barcode !== undefined && barcode.trim() !== (product.barcode || '')) {
        if (barcode.trim() !== '') {
          const existingBarcode = await Product.findOne({
            companyId,
            barcode: barcode.trim(),
            _id: { $ne: id },
          }).session(session);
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
            companyId,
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
        companyId,
        userId: req.user._id,
        action: 'PRODUCT_UPDATED',
        module: 'products',
        description: `Updated product '${product.productName}' (SKU: ${product.sku})`,
        ipAddress: req.ip || '',
        session,
      });
    });

    const updatedProduct = await Product.findOne({ _id: id, companyId })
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
    const companyId = await resolveScopedCompanyId(req);

    const result = await runInTransaction(async (session) => {
      const existing = await Product.findOne({ _id: id, companyId }).session(session).lean();
      if (!existing) {
        const err = new Error('Product not found');
        err.statusCode = 404;
        throw err;
      }

      validateQuantityForUnit(Math.abs(quantityChange), existing.unit, existing.productName);

      const adjusted = await adjustProductStock({
        companyId,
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
        companyId,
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
    const companyId = await resolveScopedCompanyId(req);

    const archived = await runInTransaction(async (session) => {
      const product = await Product.findOne({ _id: id, companyId }).session(session);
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
        companyId,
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

    const companyId = await resolveScopedCompanyId(req);

    const [saleRef, purchaseRef, ledgerRef] = await Promise.all([
      Sale.exists({ companyId, 'items.product': id }),
      Purchase.exists({ companyId, 'items.product': id }),
      InventoryLog.exists({ companyId, product: id }),
    ]);

    if (saleRef || purchaseRef || ledgerRef) {
      return sendError(
        res,
        'Cannot permanently delete product referenced by historical sales, purchases, or inventory ledger. Archive the product instead.',
        409
      );
    }

    const product = await Product.findOneAndDelete({ _id: id, companyId });
    if (!product) {
      return sendError(res, 'Product not found', 404);
    }

    return sendSuccess(res, 'Product deleted successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Restore an archived product back to active status
 * @route   PATCH /api/products/:id/restore
 * @access  Protected (Admin)
 */
const restoreProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid product ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);

    const restored = await runInTransaction(async (session) => {
      const product = await Product.findOne({ _id: id, companyId }).session(session);
      if (!product) {
        const err = new Error('Product not found');
        err.statusCode = 404;
        throw err;
      }

      if (product.status !== 'archived' && product.isActive) {
        const err = new Error('Product is already active.');
        err.statusCode = 400;
        throw err;
      }

      const skuConflict = await Product.findOne({
        companyId,
        sku: product.sku,
        _id: { $ne: product._id },
      })
        .session(session)
        .lean();
      if (skuConflict) {
        const err = new Error(`Cannot restore: SKU '${product.sku}' conflicts with another product.`);
        err.statusCode = 409;
        throw err;
      }

      if (product.barcode) {
        const barcodeConflict = await Product.findOne({
          companyId,
          barcode: product.barcode,
          _id: { $ne: product._id },
        })
          .session(session)
          .lean();
        if (barcodeConflict) {
          const err = new Error(
            `Cannot restore: barcode '${product.barcode}' conflicts with another product.`
          );
          err.statusCode = 409;
          throw err;
        }
      }

      product.status = 'active';
      product.isActive = true;
      product.archivedAt = null;
      product.archivedBy = null;
      await product.save({ session });

      await syncLowStockNotification({
        product,
        performedBy: req.user._id,
        session,
      });

      await recordActivity({
        companyId,
        userId: req.user._id,
        action: 'PRODUCT_RESTORED',
        module: 'products',
        description: `Restored product '${product.productName}' (SKU: ${product.sku})`,
        ipAddress: req.ip || '',
        session,
      });

      return product;
    });

    return sendSuccess(res, 'Product restored successfully', { product: restored });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Bounded bulk action on products (archive, restore, assign_category)
 * @route   POST /api/products/bulk
 * @access  Protected (Admin)
 */
const bulkProductAction = async (req, res, next) => {
  try {
    const { action, productIds, categoryId, forceArchiveWithStock = false } = req.body;
    const companyId = await resolveScopedCompanyId(req);

    if (action === 'assign_category') {
      if (!categoryId) {
        return sendError(res, 'categoryId is required for assign_category action', 400);
      }
      const cat = await Category.findOne({ _id: categoryId, companyId }).lean();
      if (!cat) {
        if (await Category.exists({ _id: categoryId })) {
          return sendError(res, 'Target category belongs to another company', 403);
        }
        return sendError(res, 'Target category does not exist', 404);
      }
    }

    const succeededIds = [];
    const failures = [];

    for (const productId of productIds) {
      try {
        await runInTransaction(async (session) => {
          const product = await Product.findOne({ _id: productId, companyId }).session(session);
          if (!product) {
            throw new Error('Product not found');
          }

          if (action === 'archive') {
            if (product.status === 'archived') {
              throw new Error('Already archived');
            }
            if (product.stockQuantity > 0 && !forceArchiveWithStock) {
              throw new Error(`Has ${product.stockQuantity} ${product.unit} remaining in stock`);
            }
            product.status = 'archived';
            product.isActive = false;
            product.archivedAt = new Date();
            product.archivedBy = req.user._id;
            await product.save({ session });
            await recordActivity({
              companyId,
              userId: req.user._id,
              action: 'PRODUCT_ARCHIVED',
              module: 'products',
              description: `Bulk archived '${product.productName}' (SKU: ${product.sku})`,
              ipAddress: req.ip || '',
              session,
            });
          } else if (action === 'restore') {
            if (product.status !== 'archived' && product.isActive) {
              throw new Error('Already active');
            }
            product.status = 'active';
            product.isActive = true;
            product.archivedAt = null;
            product.archivedBy = null;
            await product.save({ session });
            await syncLowStockNotification({
              product,
              performedBy: req.user._id,
              session,
            });
            await recordActivity({
              companyId,
              userId: req.user._id,
              action: 'PRODUCT_RESTORED',
              module: 'products',
              description: `Bulk restored '${product.productName}' (SKU: ${product.sku})`,
              ipAddress: req.ip || '',
              session,
            });
          } else if (action === 'assign_category') {
            product.category = categoryId;
            await product.save({ session });
            await recordActivity({
              companyId,
              userId: req.user._id,
              action: 'PRODUCT_UPDATED',
              module: 'products',
              description: `Bulk reassigned category for '${product.productName}' (SKU: ${product.sku})`,
              ipAddress: req.ip || '',
              session,
            });
          }
        });
        succeededIds.push(productId);
      } catch (err) {
        failures.push({
          productId,
          reason: err.message || 'Operation failed',
        });
      }
    }

    return sendSuccess(res, 'Bulk action completed', {
      action,
      succeededCount: succeededIds.length,
      failedCount: failures.length,
      succeededIds,
      failures,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Export authorized products as CSV with formula-injection protection
 * @route   GET /api/products/export
 * @access  Protected
 */
const exportProductsCsv = async (req, res, next) => {
  try {
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const { ids, sortBy, sortOrder } = req.query;

    let query = { ...buildProductQuery(req.query, isAdmin), companyId };
    if (ids && String(ids).trim() !== '') {
      const validIds = String(ids)
        .split(',')
        .map((v) => v.trim())
        .filter((v) => /^[0-9a-fA-F]{24}$/.test(v))
        .slice(0, 500);
      if (validIds.length > 0) {
        query = isAdmin
          ? { _id: { $in: validIds }, companyId }
          : { _id: { $in: validIds }, companyId, isActive: true, status: { $ne: 'archived' } };
      }
    }

    const allowedSortFields = isAdmin
      ? ['productName', 'sku', 'stockQuantity', 'sellingPrice', 'purchasePrice', 'createdAt', 'updatedAt']
      : ['productName', 'sku', 'stockQuantity', 'sellingPrice', 'createdAt', 'updatedAt'];
    const sort = buildSort(sortBy, sortOrder, allowedSortFields, { createdAt: -1, _id: -1 });

    const products = await Product.find(query)
      .select(isAdmin ? '' : '-purchasePrice')
      .populate('category', 'categoryName')
      .populate('supplier', isAdmin ? 'supplierName' : '')
      .sort(sort)
      .limit(1000)
      .lean();

    const headers = isAdmin
      ? [
        'Product Name',
        'SKU',
        'Barcode',
        'Category',
        'Supplier',
        'Purchase Price (INR)',
        'Selling Price (INR)',
        'Stock Quantity',
        'Minimum Stock',
        'Unit',
        'Status',
        'Updated At',
      ]
      : [
        'Product Name',
        'SKU',
        'Barcode',
        'Category',
        'Selling Price (INR)',
        'Stock Quantity',
        'Minimum Stock',
        'Unit',
        'Status',
        'Updated At',
      ];

    const rows = products.map((p) => {
      const stockStatus =
        p.status === 'archived' || !p.isActive
          ? 'Archived'
          : p.stockQuantity === 0
            ? 'Out of Stock'
            : p.stockQuantity <= p.minimumStock
              ? 'Low Stock'
              : 'In Stock';

      const base = [
        p.productName,
        p.sku,
        p.barcode || '',
        p.category?.categoryName || 'Uncategorized',
      ];
      if (isAdmin) {
        base.push(p.supplier?.supplierName || '');
        base.push(roundMoney(p.purchasePrice).toFixed(2));
      }
      base.push(
        roundMoney(p.sellingPrice).toFixed(2),
        p.stockQuantity,
        p.minimumStock,
        p.unit || 'pcs',
        stockStatus,
        p.updatedAt ? new Date(p.updatedAt).toISOString() : ''
      );
      return base.map(escapeCsvCell).join(',');
    });

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventiq-products.csv"');
    return res.status(200).send(csv);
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
  restoreProduct,
  bulkProductAction,
  exportProductsCsv,
  deleteProduct,
};
