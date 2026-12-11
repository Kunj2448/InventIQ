const {
  User,
  Company,
  Membership,
  CompanyInvite,
  ConnectionRequest,
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  InventoryLog,
  Session,
  Counter,
} = require('../models');

/**
 * Read-only database integrity verification utility (Phase 20).
 * Checks 12 critical multi-tenant, financial, and concurrency invariants.
 */
async function verifyDatabaseIntegrity() {
  const [
    negativeStockCount,
    orphanedProducts,
    orphanedMemberships,
    duplicateSkus,
    duplicateActiveMemberships,
    duplicatePendingRequests,
    duplicateActiveInvites,
    companiesMissingOwnerMembership,
    negativeTotalsSales,
    negativeTotalsPurchases,
    negativeCounters,
    invalidSuperAdmins,
  ] = await Promise.all([
    Product.countDocuments({ stockQuantity: { $lt: 0 } }),
    Product.aggregate([
      {
        $lookup: {
          from: 'categories',
          localField: 'category',
          foreignField: '_id',
          as: 'cat',
        },
      },
      { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
      { $match: { $expr: { $or: [{ $eq: ['$cat', null] }, { $ne: ['$cat.companyId', '$companyId'] }] } } },
      { $count: 'count' },
    ]),
    Membership.aggregate([
      {
        $lookup: {
          from: 'companies',
          localField: 'companyId',
          foreignField: '_id',
          as: 'comp',
        },
      },
      { $match: { comp: { $size: 0 } } },
      { $count: 'count' },
    ]),
    Product.aggregate([
      { $group: { _id: { companyId: '$companyId', sku: '$sku' }, c: { $sum: 1 } } },
      { $match: { c: { $gt: 1 } } },
      { $count: 'count' },
    ]),
    Membership.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$userId', c: { $sum: 1 } } },
      { $match: { c: { $gt: 1 } } },
      { $count: 'count' },
    ]),
    ConnectionRequest.aggregate([
      { $match: { status: 'pending' } },
      { $group: { _id: { companyId: '$companyId', requesterUserId: '$requesterUserId' }, c: { $sum: 1 } } },
      { $match: { c: { $gt: 1 } } },
      { $count: 'count' },
    ]),
    CompanyInvite.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$companyId', c: { $sum: 1 } } },
      { $match: { c: { $gt: 1 } } },
      { $count: 'count' },
    ]),
    Company.aggregate([
      {
        $lookup: {
          from: 'memberships',
          let: { cid: '$_id', oid: '$ownerUserId' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$companyId', '$$cid'] },
                    { $eq: ['$userId', '$$oid'] },
                    { $eq: ['$companyRole', 'company_admin'] },
                  ],
                },
              },
            },
          ],
          as: 'ownerMems',
        },
      },
      { $match: { ownerMems: { $size: 0 } } },
      { $count: 'count' },
    ]),
    Sale.countDocuments({ grandTotal: { $lt: 0 } }),
    Purchase.countDocuments({ totalAmount: { $lt: 0 } }),
    Counter.countDocuments({ seq: { $lt: 0 } }),
    User.countDocuments({ platformRole: 'super_admin' }),
  ]);

  const checks = {
    negativeStock: negativeStockCount,
    crossCompanyOrOrphanedProducts: orphanedProducts[0]?.count || 0,
    orphanedMemberships: orphanedMemberships[0]?.count || 0,
    duplicateCompanySkus: duplicateSkus[0]?.count || 0,
    duplicateActiveUserMemberships: duplicateActiveMemberships[0]?.count || 0,
    duplicatePendingRequests: duplicatePendingRequests[0]?.count || 0,
    duplicateActiveInvites: duplicateActiveInvites[0]?.count || 0,
    companiesMissingOwnerMembership: companiesMissingOwnerMembership[0]?.count || 0,
    negativeSalesTotals: negativeTotalsSales,
    negativePurchaseTotals: negativeTotalsPurchases,
    negativeCounters: negativeCounters,
    superAdminCount: invalidSuperAdmins,
  };

  const passed =
    checks.negativeStock === 0 &&
    checks.crossCompanyOrOrphanedProducts === 0 &&
    checks.orphanedMemberships === 0 &&
    checks.duplicateCompanySkus === 0 &&
    checks.duplicateActiveUserMemberships === 0 &&
    checks.duplicatePendingRequests === 0 &&
    checks.duplicateActiveInvites === 0 &&
    checks.companiesMissingOwnerMembership === 0 &&
    checks.negativeSalesTotals === 0 &&
    checks.negativePurchaseTotals === 0 &&
    checks.negativeCounters === 0 &&
    checks.superAdminCount <= 1;

  return { passed, checks };
}

module.exports = { verifyDatabaseIntegrity };
