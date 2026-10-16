const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const { sendSuccess, sendError } = require('../utils/apiResponse');

/**
 * @desc    Create a new Purchase Order (Increases product stock automatically)
 * @route   POST /api/purchases
 * @access  Protected (Admin / Staff)
 */
const createPurchase = async (req, res, next) => {
  try {
    const {
      invoiceNumber,
      supplier,
      purchaseDate,
      items,
      paymentStatus,
      notes,
    } = req.body;

    // Validate Supplier
    if (!supplier) {
      return sendError(res, 'Supplier reference is required', 400);
    }
    const supplierExists = await Supplier.findById(supplier);
    if (!supplierExists) {
      return sendError(res, 'Specified supplier does not exist', 404);
    }

    // Validate Items Array
    if (!items || !Array.isArray(items) || items.length === 0) {
      return sendError(res, 'Purchase order must contain at least one product item', 400);
    }

    // Auto-generate invoice number if missing
    let finalInvoiceNumber = invoiceNumber ? invoiceNumber.trim().toUpperCase() : '';
    if (!finalInvoiceNumber) {
      const randomId = Math.floor(100000 + Math.random() * 900000);
      finalInvoiceNumber = `PO-${new Date().getFullYear()}-${randomId}`;
    }

    // Check Unique Invoice Number
    const existingInvoice = await Purchase.findOne({ invoiceNumber: finalInvoiceNumber });
    if (existingInvoice) {
      return sendError(res, `Purchase invoice number '${finalInvoiceNumber}' already exists`, 400);
    }

    // Process Purchase Items & Calculate Subtotals / Total Amount
    let totalAmount = 0;
    const processedItems = [];

    for (const item of items) {
      if (!item.product) {
        return sendError(res, 'Each item must reference a product', 400);
      }

      const product = await Product.findById(item.product);
      if (!product) {
        return sendError(res, `Product with ID '${item.product}' not found`, 404);
      }

      const qty = Number(item.quantity);
      const price = Number(item.purchasePrice !== undefined ? item.purchasePrice : product.purchasePrice);

      if (isNaN(qty) || qty <= 0) {
        return sendError(res, `Invalid quantity for product '${product.productName}'. Must be at least 1.`, 400);
      }

      if (isNaN(price) || price < 0) {
        return sendError(res, `Invalid purchase price for product '${product.productName}'. Must be >= 0.`, 400);
      }

      const subtotal = qty * price;
      totalAmount += subtotal;

      processedItems.push({
        product: product._id,
        quantity: qty,
        purchasePrice: price,
        subtotal,
      });
    }

    // Create Purchase Record
    const purchase = await Purchase.create({
      invoiceNumber: finalInvoiceNumber,
      supplier,
      purchasedBy: req.user._id,
      purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
      items: processedItems,
      totalAmount,
      paymentStatus: paymentStatus || 'paid',
      notes: notes ? notes.trim() : '',
    });

    // AUTOMATIC STOCK INCREASE: Increase stock for every purchased product
    for (const item of processedItems) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stockQuantity: item.quantity },
      });
    }

    // Populate References for API Response
    const populatedPurchase = await Purchase.findById(purchase._id)
      .populate('supplier', 'supplierName contactPerson phone email')
      .populate('purchasedBy', 'fullName email role')
      .populate('items.product', 'productName sku unit stockQuantity image');

    return sendSuccess(res, 'Purchase order created and stock updated successfully', { purchase: populatedPurchase }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all purchases with searching, filtering, and pagination
 * @route   GET /api/purchases
 * @access  Protected
 */
const getPurchases = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const { search, supplier, paymentStatus, sortBy, sortOrder } = req.query;

    const query = {};

    // Search Filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [{ invoiceNumber: searchRegex }, { notes: searchRegex }];
    }

    // Supplier Filter
    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }

    // Payment Status Filter
    if (paymentStatus && ['paid', 'pending', 'partial'].includes(paymentStatus)) {
      query.paymentStatus = paymentStatus;
    }

    let sort = { purchaseDate: -1 };
    if (sortBy) {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (['purchaseDate', 'totalAmount', 'invoiceNumber', 'createdAt'].includes(sortBy)) {
        sort = { [sortBy]: order };
      }
    }

    const [purchases, total] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'supplierName contactPerson phone email')
        .populate('purchasedBy', 'fullName email role')
        .populate('items.product', 'productName sku unit')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Purchase.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Purchases fetched successfully', {
      purchases,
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
 * @desc    Get single purchase details by ID
 * @route   GET /api/purchases/:id
 * @access  Protected
 */
const getPurchaseById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid purchase ID format', 400);
    }

    const purchase = await Purchase.findById(id)
      .populate('supplier', 'supplierName contactPerson phone email address city state pincode gstNumber')
      .populate('purchasedBy', 'fullName email role')
      .populate('items.product', 'productName sku unit purchasePrice sellingPrice stockQuantity image');

    if (!purchase) {
      return sendError(res, 'Purchase order not found', 404);
    }

    return sendSuccess(res, 'Purchase details fetched successfully', { purchase });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an existing purchase order (Adjusts product stock accordingly)
 * @route   PUT /api/purchases/:id
 * @access  Protected
 */
const updatePurchase = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid purchase ID format', 400);
    }

    const purchase = await Purchase.findById(id);
    if (!purchase) {
      return sendError(res, 'Purchase order not found', 404);
    }

    const {
      supplier,
      purchaseDate,
      items,
      paymentStatus,
      notes,
    } = req.body;

    // STEP A: Revert previous stock increases
    for (const oldItem of purchase.items) {
      await Product.findByIdAndUpdate(oldItem.product, {
        $inc: { stockQuantity: -oldItem.quantity },
      });
    }

    // STEP B: Validate & Process New Items
    let totalAmount = 0;
    const processedItems = [];

    if (items && Array.isArray(items) && items.length > 0) {
      for (const item of items) {
        const product = await Product.findById(item.product);
        if (!product) {
          return sendError(res, `Product with ID '${item.product}' not found`, 404);
        }

        const qty = Number(item.quantity);
        const price = Number(item.purchasePrice !== undefined ? item.purchasePrice : product.purchasePrice);

        if (isNaN(qty) || qty <= 0) {
          return sendError(res, `Invalid quantity for product '${product.productName}'`, 400);
        }

        const subtotal = qty * price;
        totalAmount += subtotal;

        processedItems.push({
          product: product._id,
          quantity: qty,
          purchasePrice: price,
          subtotal,
        });
      }

      // STEP C: Apply New Stock Increases
      for (const newItem of processedItems) {
        await Product.findByIdAndUpdate(newItem.product, {
          $inc: { stockQuantity: newItem.quantity },
        });
      }

      purchase.items = processedItems;
      purchase.totalAmount = totalAmount;
    }

    if (supplier) purchase.supplier = supplier;
    if (purchaseDate) purchase.purchaseDate = new Date(purchaseDate);
    if (paymentStatus) purchase.paymentStatus = paymentStatus;
    if (notes !== undefined) purchase.notes = notes.trim();

    await purchase.save();

    const updatedPurchase = await Purchase.findById(id)
      .populate('supplier', 'supplierName contactPerson phone email')
      .populate('purchasedBy', 'fullName email role')
      .populate('items.product', 'productName sku unit stockQuantity');

    return sendSuccess(res, 'Purchase order and stock levels updated successfully', { purchase: updatedPurchase });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a purchase order (Reverses product stock additions)
 * @route   DELETE /api/purchases/:id
 * @access  Protected
 */
const deletePurchase = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid purchase ID format', 400);
    }

    const purchase = await Purchase.findById(id);
    if (!purchase) {
      return sendError(res, 'Purchase order not found', 404);
    }

    // REVERSE STOCK QUANTITIES: Subtract purchased quantities from product stock
    for (const item of purchase.items) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stockQuantity: -item.quantity },
      });
    }

    await Purchase.findByIdAndDelete(id);

    return sendSuccess(res, 'Purchase order deleted and stock quantities reverted successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPurchase,
  getPurchases,
  getPurchaseById,
  updatePurchase,
  deletePurchase,
};
