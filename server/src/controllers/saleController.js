const Sale = require('../models/Sale');
const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');

/**
 * @desc    Create a new Sale transaction (Automatically reduces product stock)
 * @route   POST /api/sales
 * @access  Protected (Admin / Staff)
 */
const createSale = async (req, res, next) => {
  try {
    const {
      invoiceNumber,
      saleDate,
      items,
      paymentMethod,
      paymentStatus,
      notes,
    } = req.body;

    // Validate Items Array
    if (!items || !Array.isArray(items) || items.length === 0) {
      return sendError(res, 'Sale transaction must contain at least one product item', 400);
    }

    // Auto-generate invoice number if missing
    let finalInvoiceNumber = invoiceNumber ? invoiceNumber.trim().toUpperCase() : '';
    if (!finalInvoiceNumber) {
      const randomId = Math.floor(100000 + Math.random() * 900000);
      finalInvoiceNumber = `INV-${new Date().getFullYear()}-${randomId}`;
    }

    // Check Unique Invoice Number
    const existingInvoice = await Sale.findOne({ invoiceNumber: finalInvoiceNumber });
    if (existingInvoice) {
      return sendError(res, `Sale invoice number '${finalInvoiceNumber}' already exists`, 400);
    }

    // Step 1: Pre-validate products & check stock availability BEFORE modifying stock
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

      if (!product.isActive) {
        return sendError(res, `Product '${product.productName}' is currently inactive and cannot be sold`, 400);
      }

      const qty = Number(item.quantity);
      const price = Number(item.sellingPrice !== undefined ? item.sellingPrice : product.sellingPrice);

      if (isNaN(qty) || qty <= 0) {
        return sendError(res, `Invalid quantity for product '${product.productName}'. Must be at least 1.`, 400);
      }

      // BUSINESS RULE: Check Stock Availability
      if (qty > product.stockQuantity) {
        return sendError(
          res,
          `Insufficient stock for '${product.productName}'. Available stock: ${product.stockQuantity} ${product.unit || 'pcs'}, Requested: ${qty} ${product.unit || 'pcs'}.`,
          400
        );
      }

      const subtotal = qty * price;
      totalAmount += subtotal;

      processedItems.push({
        product: product._id,
        quantity: qty,
        sellingPrice: price,
        subtotal,
      });
    }

    // Step 2: Create Sale Record
    const sale = await Sale.create({
      invoiceNumber: finalInvoiceNumber,
      soldBy: req.user._id,
      saleDate: saleDate ? new Date(saleDate) : new Date(),
      items: processedItems,
      totalAmount,
      paymentMethod: paymentMethod || 'cash',
      paymentStatus: paymentStatus || 'paid',
      notes: notes ? notes.trim() : '',
    });

    // Step 3: AUTOMATIC STOCK REDUCTION: Reduce stock for every sold product
    for (const item of processedItems) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stockQuantity: -item.quantity },
      });
    }

    // Populate references for API Response
    const populatedSale = await Sale.findById(sale._id)
      .populate('soldBy', 'fullName email role')
      .populate('items.product', 'productName sku unit stockQuantity image');

    return sendSuccess(res, 'Sale completed and product stock reduced successfully', { sale: populatedSale }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all sales with searching, filtering, and pagination
 * @route   GET /api/sales
 * @access  Protected
 */
const getSales = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const { search, paymentMethod, paymentStatus, sortBy, sortOrder } = req.query;

    const query = {};

    // Search Filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [{ invoiceNumber: searchRegex }, { notes: searchRegex }];
    }

    // Payment Method Filter
    if (paymentMethod && ['cash', 'card', 'upi', 'bank_transfer', 'other'].includes(paymentMethod)) {
      query.paymentMethod = paymentMethod;
    }

    // Payment Status Filter
    if (paymentStatus && ['paid', 'pending', 'partial'].includes(paymentStatus)) {
      query.paymentStatus = paymentStatus;
    }

    let sort = { saleDate: -1 };
    if (sortBy) {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (['saleDate', 'totalAmount', 'invoiceNumber', 'createdAt'].includes(sortBy)) {
        sort = { [sortBy]: order };
      }
    }

    const [sales, total] = await Promise.all([
      Sale.find(query)
        .populate('soldBy', 'fullName email role')
        .populate('items.product', 'productName sku unit sellingPrice')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Sale.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Sales transactions fetched successfully', {
      sales,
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
 * @desc    Get single sale transaction by ID
 * @route   GET /api/sales/:id
 * @access  Protected
 */
const getSaleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid sale ID format', 400);
    }

    const sale = await Sale.findById(id)
      .populate('soldBy', 'fullName email role')
      .populate('items.product', 'productName sku unit sellingPrice purchasePrice stockQuantity image');

    if (!sale) {
      return sendError(res, 'Sale transaction not found', 404);
    }

    return sendSuccess(res, 'Sale invoice details fetched successfully', { sale });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an existing sale transaction (Restores old stock and applies new stock reductions)
 * @route   PUT /api/sales/:id
 * @access  Protected
 */
const updateSale = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid sale ID format', 400);
    }

    const sale = await Sale.findById(id);
    if (!sale) {
      return sendError(res, 'Sale transaction not found', 404);
    }

    const {
      saleDate,
      items,
      paymentMethod,
      paymentStatus,
      notes,
    } = req.body;

    // STEP A: Temporarily restore previous stock for validation
    for (const oldItem of sale.items) {
      await Product.findByIdAndUpdate(oldItem.product, {
        $inc: { stockQuantity: oldItem.quantity },
      });
    }

    // STEP B: Validate New Items & Check Stock Availability
    let totalAmount = 0;
    const processedItems = [];

    if (items && Array.isArray(items) && items.length > 0) {
      for (const item of items) {
        const product = await Product.findById(item.product);
        if (!product) {
          // Revert stock restoration on error
          for (const revertItem of sale.items) {
            await Product.findByIdAndUpdate(revertItem.product, {
              $inc: { stockQuantity: -revertItem.quantity },
            });
          }
          return sendError(res, `Product with ID '${item.product}' not found`, 404);
        }

        const qty = Number(item.quantity);
        const price = Number(item.sellingPrice !== undefined ? item.sellingPrice : product.sellingPrice);

        if (isNaN(qty) || qty <= 0) {
          for (const revertItem of sale.items) {
            await Product.findByIdAndUpdate(revertItem.product, {
              $inc: { stockQuantity: -revertItem.quantity },
            });
          }
          return sendError(res, `Invalid quantity for product '${product.productName}'`, 400);
        }

        if (qty > product.stockQuantity) {
          for (const revertItem of sale.items) {
            await Product.findByIdAndUpdate(revertItem.product, {
              $inc: { stockQuantity: -revertItem.quantity },
            });
          }
          return sendError(
            res,
            `Insufficient stock for '${product.productName}'. Available: ${product.stockQuantity}, Requested: ${qty}.`,
            400
          );
        }

        const subtotal = qty * price;
        totalAmount += subtotal;

        processedItems.push({
          product: product._id,
          quantity: qty,
          sellingPrice: price,
          subtotal,
        });
      }

      // STEP C: Apply New Stock Reductions
      for (const newItem of processedItems) {
        await Product.findByIdAndUpdate(newItem.product, {
          $inc: { stockQuantity: -newItem.quantity },
        });
      }

      sale.items = processedItems;
      sale.totalAmount = totalAmount;
    } else {
      // Revert if items empty
      for (const revertItem of sale.items) {
        await Product.findByIdAndUpdate(revertItem.product, {
          $inc: { stockQuantity: -revertItem.quantity },
        });
      }
    }

    if (saleDate) sale.saleDate = new Date(saleDate);
    if (paymentMethod) sale.paymentMethod = paymentMethod;
    if (paymentStatus) sale.paymentStatus = paymentStatus;
    if (notes !== undefined) sale.notes = notes.trim();

    await sale.save();

    const updatedSale = await Sale.findById(id)
      .populate('soldBy', 'fullName email role')
      .populate('items.product', 'productName sku unit stockQuantity');

    return sendSuccess(res, 'Sale invoice and inventory levels updated successfully', { sale: updatedSale });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a sale transaction (Restores product stock)
 * @route   DELETE /api/sales/:id
 * @access  Protected
 */
const deleteSale = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid sale ID format', 400);
    }

    const sale = await Sale.findById(id);
    if (!sale) {
      return sendError(res, 'Sale transaction not found', 404);
    }

    // RESTORE PRODUCT STOCK: Add sold quantities back to product stock
    for (const item of sale.items) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stockQuantity: item.quantity },
      });
    }

    await Sale.findByIdAndDelete(id);

    return sendSuccess(res, 'Sale transaction deleted and product stock restored successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSale,
  getSales,
  getSaleById,
  updateSale,
  deleteSale,
};
