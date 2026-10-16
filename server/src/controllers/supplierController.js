const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Purchase = require('../models/Purchase');
const { sendSuccess, sendError } = require('../utils/apiResponse');

// Seed default suppliers if collection is empty
const seedDefaultSuppliers = async () => {
  const count = await Supplier.countDocuments();
  if (count === 0) {
    await Supplier.insertMany([
      {
        supplierName: 'TechSource Wholesale Corp',
        contactPerson: 'David Miller',
        phone: '+1 800-555-0122',
        email: 'orders@techsource.com',
        address: '100 Silicon Way',
        city: 'San Jose',
        state: 'CA',
        pincode: '95110',
        gstNumber: '27AAAAA0000A1Z5',
        notes: 'Primary hardware vendor for electronics catalog',
        isActive: true,
      },
      {
        supplierName: 'Global Paper & Stationers',
        contactPerson: 'Sarah Jenkins',
        phone: '+1 800-555-0144',
        email: 'sales@globalpaper.com',
        address: '45 Industrial Pkwy',
        city: 'Chicago',
        state: 'IL',
        pincode: '60601',
        gstNumber: '27BBBBB1111B1Z2',
        notes: 'Office supplies, paper, and desk stationery',
        isActive: true,
      },
      {
        supplierName: 'Apex Trade Distributors',
        contactPerson: 'Robert Chen',
        phone: '+1 800-555-0188',
        email: 'supply@apextrade.com',
        address: '88 Commerce Blvd',
        city: 'Dallas',
        state: 'TX',
        pincode: '75201',
        gstNumber: '27CCCCC2222C1Z9',
        notes: 'General consumer goods and bulk distribution',
        isActive: true,
      },
    ]);
  }
};

/**
 * @desc    Create a new supplier
 * @route   POST /api/suppliers
 * @access  Protected
 */
const createSupplier = async (req, res, next) => {
  try {
    const {
      supplierName,
      contactPerson,
      phone,
      email,
      address,
      city,
      state,
      pincode,
      gstNumber,
      notes,
      isActive,
    } = req.body;

    // Validate Required Fields
    if (!supplierName || !phone || !email || !address) {
      return sendError(res, 'Please provide supplierName, phone, email, and address', 400);
    }

    // Validate Email Regex
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(email.trim())) {
      return sendError(res, 'Please provide a valid email address', 400);
    }

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = supplierName.trim();
    const trimmedPhone = phone.trim();

    // Prevent duplicate supplier based on Email or (Name + Phone)
    const existing = await Supplier.findOne({
      $or: [
        { email: trimmedEmail },
        {
          supplierName: { $regex: new RegExp(`^${trimmedName}$`, 'i') },
          phone: trimmedPhone,
        },
      ],
    });

    if (existing) {
      return sendError(
        res,
        'A supplier with this email address or (name + phone) combination already exists',
        400
      );
    }

    const supplier = await Supplier.create({
      supplierName: trimmedName,
      contactPerson: contactPerson ? contactPerson.trim() : '',
      phone: trimmedPhone,
      email: trimmedEmail,
      address: address.trim(),
      city: city ? city.trim() : '',
      state: state ? state.trim() : '',
      pincode: pincode ? pincode.trim() : '',
      gstNumber: gstNumber ? gstNumber.trim().toUpperCase() : '',
      notes: notes ? notes.trim() : '',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });

    return sendSuccess(
      res,
      'Supplier created successfully',
      { supplier: { ...supplier.toObject(), productsSuppliedCount: 0, totalPurchasesCount: 0 } },
      201
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all suppliers with metrics, searching, filtering, and pagination
 * @route   GET /api/suppliers
 * @access  Protected
 */
const getSuppliers = async (req, res, next) => {
  try {
    await seedDefaultSuppliers();

    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const { search, status, sortBy, sortOrder } = req.query;

    const query = {};

    // Search Filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { supplierName: searchRegex },
        { contactPerson: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
        { city: searchRegex },
        { gstNumber: searchRegex },
      ];
    }

    // Status Filter
    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'inactive') {
      query.isActive = false;
    }

    // Execute query
    const [suppliers, total] = await Promise.all([
      Supplier.find(query).sort({ supplierName: 1 }),
      Supplier.countDocuments(query),
    ]);

    // Aggregate Product Counts and Purchase Counts for each Supplier
    const supplierIds = suppliers.map((sup) => sup._id);

    const [productCounts, purchaseCounts] = await Promise.all([
      Product.aggregate([
        { $match: { supplier: { $in: supplierIds } } },
        { $group: { _id: '$supplier', count: { $sum: 1 } } },
      ]),
      Purchase.aggregate([
        { $match: { supplier: { $in: supplierIds } } },
        { $group: { _id: '$supplier', count: { $sum: 1 } } },
      ]),
    ]);

    const prodMap = {};
    productCounts.forEach((item) => {
      prodMap[item._id.toString()] = item.count;
    });

    const purchaseMap = {};
    purchaseCounts.forEach((item) => {
      purchaseMap[item._id.toString()] = item.count;
    });

    let suppliersWithMetrics = suppliers.map((sup) => ({
      ...sup.toObject(),
      productsSuppliedCount: prodMap[sup._id.toString()] || 0,
      totalPurchasesCount: purchaseMap[sup._id.toString()] || 0,
    }));

    // In-memory Sorting
    if (sortBy === 'productsSuppliedCount') {
      suppliersWithMetrics.sort((a, b) => {
        return sortOrder === 'asc'
          ? a.productsSuppliedCount - b.productsSuppliedCount
          : b.productsSuppliedCount - a.productsSuppliedCount;
      });
    } else if (sortBy === 'supplierName') {
      suppliersWithMetrics.sort((a, b) => {
        return sortOrder === 'asc'
          ? a.supplierName.localeCompare(b.supplierName)
          : b.supplierName.localeCompare(a.supplierName);
      });
    } else if (sortBy === 'createdAt') {
      suppliersWithMetrics.sort((a, b) => {
        return sortOrder === 'asc'
          ? new Date(a.createdAt) - new Date(b.createdAt)
          : new Date(b.createdAt) - new Date(a.createdAt);
      });
    }

    // Pagination Slicing
    const paginatedSuppliers = suppliersWithMetrics.slice(skip, skip + limit);
    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Suppliers fetched successfully', {
      suppliers: paginatedSuppliers,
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
 * @desc    Get detailed supplier information including products supplied list & purchase orders
 * @route   GET /api/suppliers/:id
 * @access  Protected
 */
const getSupplierById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid supplier ID format', 400);
    }

    const supplier = await Supplier.findById(id);
    if (!supplier) {
      return sendError(res, 'Supplier not found', 404);
    }

    // Fetch Products Supplied by this vendor
    const productsSupplied = await Product.find({ supplier: id })
      .select('productName sku stockQuantity purchasePrice sellingPrice unit isActive')
      .populate('category', 'categoryName');

    // Fetch Purchases from this vendor
    const purchasesHistory = await Purchase.find({ supplier: id })
      .select('invoiceNumber purchaseDate totalAmount paymentStatus items')
      .sort({ purchaseDate: -1 })
      .limit(10);

    return sendSuccess(res, 'Supplier details fetched successfully', {
      supplier: {
        ...supplier.toObject(),
        productsSuppliedCount: productsSupplied.length,
        totalPurchasesCount: purchasesHistory.length,
        productsSupplied,
        purchasesHistory,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update supplier details
 * @route   PUT /api/suppliers/:id
 * @access  Protected
 */
const updateSupplier = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid supplier ID format', 400);
    }

    const supplier = await Supplier.findById(id);
    if (!supplier) {
      return sendError(res, 'Supplier not found', 404);
    }

    const {
      supplierName,
      contactPerson,
      phone,
      email,
      address,
      city,
      state,
      pincode,
      gstNumber,
      notes,
      isActive,
    } = req.body;

    // Email validation if updated
    if (email && email.trim().toLowerCase() !== supplier.email) {
      const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
      if (!emailRegex.test(email.trim())) {
        return sendError(res, 'Please provide a valid email address', 400);
      }
      const existingEmail = await Supplier.findOne({
        email: email.trim().toLowerCase(),
        _id: { $ne: id },
      });
      if (existingEmail) {
        return sendError(res, 'A supplier with this email address already exists', 400);
      }
      supplier.email = email.trim().toLowerCase();
    }

    if (supplierName) supplier.supplierName = supplierName.trim();
    if (contactPerson !== undefined) supplier.contactPerson = contactPerson.trim();
    if (phone) supplier.phone = phone.trim();
    if (address) supplier.address = address.trim();
    if (city !== undefined) supplier.city = city.trim();
    if (state !== undefined) supplier.state = state.trim();
    if (pincode !== undefined) supplier.pincode = pincode.trim();
    if (gstNumber !== undefined) supplier.gstNumber = gstNumber.trim().toUpperCase();
    if (notes !== undefined) supplier.notes = notes.trim();
    if (isActive !== undefined) supplier.isActive = Boolean(isActive);

    await supplier.save();

    const [productsCount, purchasesCount] = await Promise.all([
      Product.countDocuments({ supplier: id }),
      Purchase.countDocuments({ supplier: id }),
    ]);

    return sendSuccess(res, 'Supplier updated successfully', {
      supplier: {
        ...supplier.toObject(),
        productsSuppliedCount: productsCount,
        totalPurchasesCount: purchasesCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a supplier (Protected: Check existing products & purchases!)
 * @route   DELETE /api/suppliers/:id
 * @access  Protected
 */
const deleteSupplier = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid supplier ID format', 400);
    }

    // Business Rule Check: Check assigned products & purchases
    const [productsCount, purchasesCount] = await Promise.all([
      Product.countDocuments({ supplier: id }),
      Purchase.countDocuments({ supplier: id }),
    ]);

    if (productsCount > 0 || purchasesCount > 0) {
      return sendError(
        res,
        `Cannot delete supplier because ${productsCount} product(s) and ${purchasesCount} purchase order(s) are associated with this vendor.`,
        400
      );
    }

    const supplier = await Supplier.findByIdAndDelete(id);
    if (!supplier) {
      return sendError(res, 'Supplier not found', 404);
    }

    return sendSuccess(res, 'Supplier deleted successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSupplier,
  getSuppliers,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
};
