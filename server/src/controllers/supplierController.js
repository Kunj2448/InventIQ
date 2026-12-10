const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Purchase = require('../models/Purchase');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { buildSort } = require('../utils/queryHelpers');
const { roundMoney } = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { toObjectId } = require('../utils/tenantRepository');

async function resolveScopedCompanyId(req) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ allowAutoTestCompany: true }))
  );
}

// Seed default suppliers if collection is empty
const seedDefaultSuppliers = async () => {
  const count = await Supplier.countDocuments();
  if (count === 0) {
    const companyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });
    await Supplier.insertMany([
      {
        companyId,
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
        companyId,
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
        companyId,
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
    const companyId = await resolveScopedCompanyId(req);

    // Prevent duplicate supplier within company based on Email or (Name + Phone)
    const existing = await Supplier.findOne({
      companyId,
      $or: [
        { email: trimmedEmail },
        {
          supplierName: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i') },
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
      companyId,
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
    const { page, limit, skip } = parsePagination(req.query, 10);
    const { search, status, sortBy, sortOrder } = req.query;
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);

    const matchStage = { companyId: companyOid };

    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      matchStage.$or = [
        { supplierName: searchRegex },
        { contactPerson: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
        { city: searchRegex },
        { gstNumber: searchRegex },
      ];
    }

    if (status === 'active') {
      matchStage.isActive = true;
    } else if (status === 'inactive') {
      matchStage.isActive = false;
    }

    const allowedSortFields = [
      'supplierName',
      'productsSuppliedCount',
      'totalPurchasesCount',
      'totalPurchasesAmount',
      'createdAt',
      'updatedAt',
    ];
    const sortStage = buildSort(sortBy, sortOrder, allowedSortFields, { supplierName: 1, _id: 1 });
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [agg, supSummaryAgg, recentPurchaseAgg] = await Promise.all([
      Supplier.aggregate([
        { $match: matchStage },
        {
          $lookup: {
            from: 'products',
            localField: '_id',
            foreignField: 'supplier',
            pipeline: [{ $match: { companyId: companyOid } }, { $count: 'count' }],
            as: 'productStats',
          },
        },
        {
          $lookup: {
            from: 'purchases',
            localField: '_id',
            foreignField: 'supplier',
            pipeline: [
              { $match: { companyId: companyOid, status: { $ne: 'cancelled' } } },
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  totalSpent: { $sum: '$totalAmount' },
                  lastPurchaseDate: { $max: '$purchaseDate' },
                },
              },
            ],
            as: 'purchaseStats',
          },
        },
        {
          $addFields: {
            productsSuppliedCount: { $ifNull: [{ $arrayElemAt: ['$productStats.count', 0] }, 0] },
            totalPurchasesCount: { $ifNull: [{ $arrayElemAt: ['$purchaseStats.count', 0] }, 0] },
            totalPurchasesAmount: { $ifNull: [{ $arrayElemAt: ['$purchaseStats.totalSpent', 0] }, 0] },
            lastPurchaseDate: { $ifNull: [{ $arrayElemAt: ['$purchaseStats.lastPurchaseDate', 0] }, null] },
          },
        },
        { $project: { productStats: 0, purchaseStats: 0 } },
        { $sort: sortStage },
        {
          $facet: {
            data: [{ $skip: skip }, { $limit: limit }],
            totalCount: [{ $count: 'total' }],
          },
        },
      ]),
      Supplier.aggregate([
        { $match: { companyId: companyOid } },
        {
          $group: {
            _id: null,
            totalSuppliers: { $sum: 1 },
            activeSuppliers: { $sum: { $cond: ['$isActive', 1, 0] } },
            inactiveSuppliers: { $sum: { $cond: ['$isActive', 0, 1] } },
          },
        },
      ]),
      Purchase.aggregate([
        {
          $match: {
            companyId: companyOid,
            status: { $ne: 'cancelled' },
            purchaseDate: { $gte: thirtyDaysAgo },
          },
        },
        {
          $group: {
            _id: '$supplier',
            spent: { $sum: '$totalAmount' },
          },
        },
        {
          $group: {
            _id: null,
            suppliersWithRecentPurchases: { $sum: 1 },
            periodExpenditure30d: { $sum: '$spent' },
          },
        },
      ]),
    ]);

    const paginatedSuppliers = (agg?.[0]?.data || []).map((s) => ({
      ...s,
      totalPurchasesAmount: roundMoney(s.totalPurchasesAmount || 0),
    }));
    const total = agg?.[0]?.totalCount?.[0]?.total || 0;
    const totalPages = Math.ceil(total / limit) || 1;
    const ss = supSummaryAgg[0] || { totalSuppliers: 0, activeSuppliers: 0, inactiveSuppliers: 0 };
    const rp = recentPurchaseAgg[0] || { suppliersWithRecentPurchases: 0, periodExpenditure30d: 0 };

    return sendSuccess(res, 'Suppliers fetched successfully', {
      suppliers: paginatedSuppliers,
      summary: {
        totalSuppliers: ss.totalSuppliers,
        activeSuppliers: ss.activeSuppliers,
        inactiveSuppliers: ss.inactiveSuppliers,
        suppliersWithRecentPurchases: rp.suppliersWithRecentPurchases,
        periodExpenditure30d: roundMoney(rp.periodExpenditure30d),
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
 * @desc    Lightweight bounded supplier options for dropdowns
 * @route   GET /api/suppliers/options
 * @access  Protected (Admin)
 */
const getSupplierOptions = async (req, res, next) => {
  try {
    const { limit } = parsePagination(req.query, 50);
    const { search } = req.query;
    const companyId = await resolveScopedCompanyId(req);
    const query = { companyId, isActive: true };
    if (search && String(search).trim() !== '') {
      query.supplierName = new RegExp(escapeRegex(search), 'i');
    }

    const suppliers = await Supplier.find(query)
      .select('_id supplierName')
      .sort({ supplierName: 1 })
      .limit(limit)
      .lean();

    return sendSuccess(res, 'Supplier options fetched successfully', { suppliers });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get detailed supplier information including accurate lifetime purchase metrics
 * @route   GET /api/suppliers/:id
 * @access  Protected (Admin)
 */
const getSupplierById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid supplier ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);

    const supplier = await Supplier.findOne({ _id: id, companyId }).lean();
    if (!supplier) {
      return sendError(res, 'Supplier not found', 404);
    }

    const { page: purchasePage, limit: purchaseLimit, skip: purchaseSkip } = parsePagination(
      { page: req.query.purchasePage || req.query.page, limit: req.query.purchaseLimit || req.query.limit },
      8
    );

    const [productsSupplied, purchasesHistory, lifetimeStats] = await Promise.all([
      Product.find({ companyId, supplier: id })
        .select('productName sku stockQuantity purchasePrice sellingPrice unit isActive status')
        .populate('category', 'categoryName')
        .sort({ productName: 1 })
        .lean(),
      Purchase.find({ companyId, supplier: id, status: { $ne: 'cancelled' } })
        .select('invoiceNumber purchaseDate totalAmount paymentStatus status items')
        .sort({ purchaseDate: -1, _id: -1 })
        .skip(purchaseSkip)
        .limit(purchaseLimit)
        .lean(),
      Purchase.aggregate([
        { $match: { companyId: companyOid, supplier: supplier._id, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            totalPurchasesCount: { $sum: 1 },
            totalPurchasesAmount: { $sum: '$totalAmount' },
            lastPurchaseDate: { $max: '$purchaseDate' },
          },
        },
      ]),
    ]);

    const lifetime = lifetimeStats[0] || {
      totalPurchasesCount: 0,
      totalPurchasesAmount: 0,
      lastPurchaseDate: null,
    };
    const purchaseTotalPages = Math.ceil(lifetime.totalPurchasesCount / purchaseLimit) || 1;

    return sendSuccess(res, 'Supplier details fetched successfully', {
      supplier: {
        ...supplier,
        productsSuppliedCount: productsSupplied.length,
        totalPurchasesCount: lifetime.totalPurchasesCount,
        totalPurchasesAmount: roundMoney(lifetime.totalPurchasesAmount),
        lastPurchaseDate: lifetime.lastPurchaseDate,
        productsSupplied,
        purchasesHistory,
        purchasesPagination: {
          total: lifetime.totalPurchasesCount,
          page: purchasePage,
          pages: purchaseTotalPages,
          limit: purchaseLimit,
          hasNextPage: purchasePage < purchaseTotalPages,
          hasPrevPage: purchasePage > 1,
        },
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

    const companyId = await resolveScopedCompanyId(req);
    const supplier = await Supplier.findOne({ _id: id, companyId });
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
        companyId,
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
      Product.countDocuments({ companyId, supplier: id }),
      Purchase.countDocuments({ companyId, supplier: id }),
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

    const companyId = await resolveScopedCompanyId(req);

    // Business Rule Check: Check assigned products & purchases
    const [productsCount, purchasesCount] = await Promise.all([
      Product.countDocuments({ companyId, supplier: id }),
      Purchase.countDocuments({ companyId, supplier: id }),
    ]);

    if (productsCount > 0 || purchasesCount > 0) {
      return sendError(
        res,
        `Cannot delete supplier because ${productsCount} product(s) and ${purchasesCount} purchase order(s) are associated with this vendor.`,
        400
      );
    }

    const supplier = await Supplier.findOneAndDelete({ _id: id, companyId });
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
  getSupplierOptions,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
};
