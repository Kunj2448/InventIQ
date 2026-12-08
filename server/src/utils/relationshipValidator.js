const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const Company = require('../models/Company');
const CompanyInvite = require('../models/CompanyInvite');
const Membership = require('../models/Membership');
const User = require('../models/User');
const { toObjectId } = require('./tenantRepository');

class CrossTenantReferenceError extends Error {
  constructor(message, code = 'CROSS_TENANT_REFERENCE') {
    super(message);
    this.name = 'CrossTenantReferenceError';
    this.statusCode = 403;
    this.code = code;
  }
}

async function ensureBelongsToCompany(Model, id, companyId, label, session = null) {
  if (!id) {
    throw new CrossTenantReferenceError(`${label} reference is required.`);
  }
  const oid = toObjectId(companyId);
  const query = Model.findOne({ _id: id, companyId: oid }).select('_id companyId');
  if (session) query.session(session);
  const doc = await query.lean();
  if (!doc) {
    throw new CrossTenantReferenceError(
      `${label} (${String(id)}) does not exist within company ${String(oid)}.`
    );
  }
  return doc;
}

async function validateProductReferences(companyId, { categoryId, supplierId }, session = null) {
  const oid = toObjectId(companyId);
  if (categoryId) {
    await ensureBelongsToCompany(Category, categoryId, oid, 'Category', session);
  }
  if (supplierId) {
    await ensureBelongsToCompany(Supplier, supplierId, oid, 'Supplier', session);
  }
  return true;
}

async function validatePurchaseReferences(
  companyId,
  { supplierId, items = [], purchasedByUserId = null, enforceMembership = false },
  session = null
) {
  const oid = toObjectId(companyId);
  if (supplierId) {
    await ensureBelongsToCompany(Supplier, supplierId, oid, 'Supplier', session);
  }
  for (const item of items) {
    await ensureBelongsToCompany(Product, item.product, oid, 'Purchase item product', session);
  }
  if (purchasedByUserId && enforceMembership) {
    const query = Membership.findOne({
      companyId: oid,
      userId: purchasedByUserId,
      status: 'active',
    }).select('_id');
    if (session) query.session(session);
    const membership = await query.lean();
    if (!membership) {
      throw new CrossTenantReferenceError(
        `User (${String(purchasedByUserId)}) does not hold an active membership in company ${String(oid)}.`
      );
    }
  }
  return true;
}

async function validateSaleReferences(
  companyId,
  { items = [], soldByUserId = null, enforceMembership = false },
  session = null
) {
  const oid = toObjectId(companyId);
  for (const item of items) {
    await ensureBelongsToCompany(Product, item.product, oid, 'Sale item product', session);
  }
  if (soldByUserId && enforceMembership) {
    const query = Membership.findOne({
      companyId: oid,
      userId: soldByUserId,
      status: 'active',
    }).select('_id');
    if (session) query.session(session);
    const membership = await query.lean();
    if (!membership) {
      throw new CrossTenantReferenceError(
        `User (${String(soldByUserId)}) does not hold an active membership in company ${String(oid)}.`
      );
    }
  }
  return true;
}

async function validateInventoryLogReferences(
  companyId,
  { productId, referenceType = null, referenceObjectId = null },
  session = null
) {
  const oid = toObjectId(companyId);
  await ensureBelongsToCompany(Product, productId, oid, 'Product', session);
  if (referenceObjectId && referenceType === 'Purchase') {
    await ensureBelongsToCompany(Purchase, referenceObjectId, oid, 'Purchase', session);
  } else if (referenceObjectId && referenceType === 'Sale') {
    await ensureBelongsToCompany(Sale, referenceObjectId, oid, 'Sale', session);
  }
  return true;
}

async function validateMembershipReferences(companyId, { userId }, session = null) {
  const oid = toObjectId(companyId);
  const cQuery = Company.findById(oid).select('_id');
  const uQuery = User.findById(userId).select('_id');
  if (session) {
    cQuery.session(session);
    uQuery.session(session);
  }
  const [company, user] = await Promise.all([cQuery.lean(), uQuery.lean()]);
  if (!company) {
    throw new CrossTenantReferenceError(`Company (${String(oid)}) not found.`);
  }
  if (!user) {
    throw new CrossTenantReferenceError(`User (${String(userId)}) not found.`);
  }
  return true;
}

async function validateConnectionRequestReferences(
  companyId,
  { inviteId, requesterUserId, reviewedByUserId = null },
  session = null
) {
  const oid = toObjectId(companyId);
  await validateMembershipReferences(oid, { userId: requesterUserId }, session);
  await ensureBelongsToCompany(CompanyInvite, inviteId, oid, 'CompanyInvite', session);
  if (reviewedByUserId) {
    const rQuery = User.findById(reviewedByUserId).select('_id');
    if (session) rQuery.session(session);
    const reviewer = await rQuery.lean();
    if (!reviewer) {
      throw new CrossTenantReferenceError(`Reviewer (${String(reviewedByUserId)}) not found.`);
    }
  }
  return true;
}

module.exports = {
  CrossTenantReferenceError,
  ensureBelongsToCompany,
  validateProductReferences,
  validatePurchaseReferences,
  validateSaleReferences,
  validateInventoryLogReferences,
  validateMembershipReferences,
  validateConnectionRequestReferences,
};
