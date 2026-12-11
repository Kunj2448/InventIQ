const Company = require('../models/Company');
const User = require('../models/User');
const Membership = require('../models/Membership');
const MembershipHistory = require('../models/MembershipHistory');
const ConnectionRequest = require('../models/ConnectionRequest');
const Notification = require('../models/Notification');
const Session = require('../models/Session');
const { runInTransaction } = require('../utils/transaction');
const { assertActiveCompanyWriteFence } = require('../utils/tenantAuthorization');
const { createTenantRepository } = require('../utils/tenantRepository');
const {
  PERMISSION_VOCABULARY,
  STAFF_ASSIGNABLE_SET,
  validateStaffPermissions,
} = require('../utils/permissions');
const { logSecurityEvent } = require('../utils/securityLogger');

class MembershipError extends Error {
  constructor(message, statusCode = 400, code = 'MEMBERSHIP_ERROR') {
    super(message);
    this.name = 'MembershipError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeMember(doc, company) {
  const userObj = doc.userId && typeof doc.userId === 'object' ? doc.userId : null;
  const isOwner =
    Boolean(company?.ownerUserId) &&
    String(company.ownerUserId) === String(userObj?._id || doc.userId);

  return {
    id: String(doc._id),
    membershipId: String(doc._id),
    companyId: String(doc.companyId),
    userId: String(userObj?._id || doc.userId),
    fullName: userObj?.fullName || 'Unknown User',
    email: userObj?.email || '',
    emailVerified: Boolean(userObj?.emailVerifiedAt),
    employeeId: doc.employeeId || '',
    companyRole: doc.companyRole,
    isOwner,
    designation: doc.designation || '',
    department: doc.department || '',
    status: doc.status,
    permissions:
      doc.companyRole === 'company_admin'
        ? [...PERMISSION_VOCABULARY]
        : (doc.permissions || []).filter((p) => STAFF_ASSIGNABLE_SET.has(p)),
    joinedAt: doc.joinedAt || doc.createdAt,
    suspendedAt: doc.suspendedAt || null,
    suspensionReason: doc.suspensionReason || '',
    removedAt: doc.removedAt || doc.revokedAt || null,
    removalReason: doc.removalReason || '',
    removalType: doc.removalType || '',
    statusReason: doc.statusReason || '',
    updatedAt: doc.updatedAt,
  };
}

function serializeHistoryItem(doc) {
  const actorObj = doc.actorUserId && typeof doc.actorUserId === 'object' ? doc.actorUserId : null;
  return {
    id: String(doc._id),
    eventType: doc.eventType,
    previousStatus: doc.previousStatus || '',
    newStatus: doc.newStatus || '',
    previousPermissions: doc.previousPermissions || [],
    newPermissions: doc.newPermissions || [],
    previousDesignation: doc.previousDesignation || '',
    newDesignation: doc.newDesignation || '',
    previousDepartment: doc.previousDepartment || '',
    newDepartment: doc.newDepartment || '',
    reason: doc.reason || '',
    actorName:
      actorObj?.fullName ||
      doc.actorNameSnapshot ||
      actorObj?.email ||
      doc.actorEmailSnapshot ||
      (doc.actorUserId ? 'Company Administrator' : 'System'),
    actorEmail: actorObj?.email || doc.actorEmailSnapshot || '',
    createdAt: doc.createdAt,
  };
}

async function createAccountNotification({ recipientUserId, companyId, title, message, type = 'info', dedupKey }, session) {
  try {
    await Notification.create(
      [
        {
          companyId,
          scope: 'account',
          recipientUserId,
          title,
          message,
          type,
          module: 'staff',
          dedupKey,
        },
      ],
      { session }
    );
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
}

async function assertTargetNotProtectedOwner({ company, targetMembership, session = null }) {
  const targetUserId = String(targetMembership.userId?._id || targetMembership.userId);
  if (company?.ownerUserId && String(company.ownerUserId) === targetUserId) {
    throw new MembershipError(
      'The company owner cannot be suspended, removed, demoted, or have permissions restricted.',
      403,
      'OWNER_PROTECTED'
    );
  }
  if (targetMembership.companyRole === 'company_admin') {
    const activeAdmins = await Membership.countDocuments({
      companyId: company._id,
      companyRole: 'company_admin',
      status: 'active',
    }).session(session);
    if (activeAdmins <= 1) {
      throw new MembershipError(
        'Cannot modify or remove the final active company administrator.',
        403,
        'FINAL_ADMIN_PROTECTED'
      );
    }
    throw new MembershipError(
      'Company administrators cannot be modified through Staff membership controls.',
      403,
      'COMPANY_ADMIN_PROTECTED'
    );
  }
}

async function listCompanyMembers(companyId, query = {}) {
  const {
    search = '',
    status = 'all',
    designation = '',
    sortBy = 'joinedAt',
    sortOrder = 'desc',
    page = 1,
    limit = 10,
  } = query;

  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company) {
    throw new MembershipError('Company not found.', 404, 'COMPANY_NOT_FOUND');
  }

  const memberRepo = createTenantRepository(Membership, companyId);
  const reqRepo = createTenantRepository(ConnectionRequest, companyId);

  const filter = {};
  if (status && status !== 'all') {
    filter.status = status;
  }
  if (designation && designation.trim()) {
    filter.designation = new RegExp(`^${escapeRegex(designation.trim())}$`, 'i');
  }

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    const matchingUsers = await User.find({
      $or: [{ fullName: rx }, { email: rx }],
    })
      .select('_id')
      .limit(200)
      .lean();
    const userIds = matchingUsers.map((u) => u._id);
    filter.$or = [{ employeeId: rx }, ...(userIds.length > 0 ? [{ userId: { $in: userIds } }] : [])];
  }

  const direction = sortOrder === 'asc' ? 1 : -1;
  const sortSpec =
    sortBy === 'employeeId'
      ? { employeeId: direction, joinedAt: -1 }
      : sortBy === 'status'
        ? { status: direction, joinedAt: -1 }
        : { joinedAt: direction };

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [rows, total, totalMembers, activeCount, suspendedCount, staffActiveCount, pendingRequestsCount] =
    await Promise.all([
      memberRepo
        .find(filter, {
          populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
          sort: sortSpec,
          skip,
          limit: safeLimit,
          lean: true,
        }),
      memberRepo.countDocuments(filter),
      memberRepo.countDocuments({ status: { $in: ['active', 'suspended'] } }),
      memberRepo.countDocuments({ status: 'active' }),
      memberRepo.countDocuments({ status: 'suspended' }),
      memberRepo.countDocuments({ status: 'active', companyRole: 'staff' }),
      reqRepo.countDocuments({ status: 'pending', expiresAt: { $gt: new Date() } }),
    ]);

  let items = rows.map((row) => serializeMember(row, company));
  if (sortBy === 'fullName') {
    items = items.sort((a, b) =>
      sortOrder === 'asc'
        ? a.fullName.localeCompare(b.fullName)
        : b.fullName.localeCompare(a.fullName)
    );
  }

  return {
    items,
    summary: {
      totalMembers,
      activeMembers: activeCount,
      suspendedMembers: suspendedCount,
      activeStaff: staffActiveCount,
      pendingRequests: pendingRequestsCount,
      includesOwnerInMemberCounts: true,
    },
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function getCompanyMemberById(companyId, membershipId) {
  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company) {
    throw new MembershipError('Company not found.', 404, 'COMPANY_NOT_FOUND');
  }

  const memberRepo = createTenantRepository(Membership, companyId);
  const member = await memberRepo.findById(membershipId, {
    populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
    lean: true,
  });

  if (!member) {
    throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
  }

  const historyRepo = createTenantRepository(MembershipHistory, companyId);
  const historyRows = await historyRepo.find(
    { membershipId: member._id },
    {
      populate: { path: 'actorUserId', select: 'fullName email' },
      sort: { createdAt: -1 },
      limit: 25,
      lean: true,
    }
  );

  return {
    member: serializeMember(member, company),
    company: {
      id: String(company._id),
      companyName: company.companyName,
    },
    history: historyRows.map(serializeHistoryItem),
  };
}

async function updateMemberProfile({ companyId, membershipId, actorUser, designation = '', department = '' }) {
  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company || company.status !== 'active') {
    throw new MembershipError('Active company workspace is required.', 403, 'COMPANY_SUSPENDED');
  }

  return runInTransaction(async (session) => {
    await assertActiveCompanyWriteFence(companyId, session);
    const memberRepo = createTenantRepository(Membership, companyId);
    const existing = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    if (!existing) {
      throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
    }
    if (existing.status === 'revoked') {
      throw new MembershipError(
        'Cannot update designation of a removed membership.',
        409,
        'INVALID_MEMBERSHIP_TRANSITION'
      );
    }

    const updated = await memberRepo.findOneAndUpdate(
      { _id: membershipId, status: { $in: ['active', 'suspended'] } },
      {
        $set: {
          designation: String(designation || '').trim(),
          department: String(department || '').trim(),
          updatedBy: actorUser._id,
        },
      },
      { session }
    );
    if (!updated) {
      throw new MembershipError('Membership update conflict. Please refresh.', 409, 'MEMBERSHIP_CONFLICT');
    }

    const historyRepo = createTenantRepository(MembershipHistory, companyId);
    await historyRepo.create(
      {
        membershipId: existing._id,
        targetUserId: existing.userId._id || existing.userId,
        actorUserId: actorUser._id,
        actorNameSnapshot: actorUser.fullName || '',
        actorEmailSnapshot: actorUser.email || '',
        eventType: 'designation_updated',
        previousStatus: existing.status,
        newStatus: existing.status,
        previousDesignation: existing.designation || '',
        newDesignation: updated.designation || '',
        previousDepartment: existing.department || '',
        newDepartment: updated.department || '',
        reason: 'Updated employee designation/department',
      },
      { session }
    );

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'EMPLOYEE_DESIGNATION_UPDATED',
      moduleName: 'staff',
      description: `Updated designation for ${existing.employeeId || String(existing._id)}`,
      targetId: existing._id,
      metadata: {
        employeeId: existing.employeeId,
        newDesignation: updated.designation,
        newDepartment: updated.department,
      },
      session,
    });

    const populated = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    return serializeMember(populated, company);
  });
}

async function updateMemberPermissions({ companyId, membershipId, actorUser, permissions }) {
  let validatedPermissions;
  try {
    validatedPermissions = validateStaffPermissions(permissions);
  } catch (err) {
    throw new MembershipError(
      err.message,
      err.statusCode || 400,
      err.code || 'INVALID_PERMISSIONS'
    );
  }

  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company || company.status !== 'active') {
    throw new MembershipError('Active company workspace is required.', 403, 'COMPANY_SUSPENDED');
  }

  return runInTransaction(async (session) => {
    await assertActiveCompanyWriteFence(companyId, session);
    const memberRepo = createTenantRepository(Membership, companyId);
    const existing = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    if (!existing) {
      throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
    }

    await assertTargetNotProtectedOwner({ company, targetMembership: existing, session });

    if (existing.status === 'revoked') {
      throw new MembershipError(
        'Cannot update permissions for a removed membership.',
        409,
        'INVALID_MEMBERSHIP_TRANSITION'
      );
    }

    const updated = await memberRepo.findOneAndUpdate(
      { _id: membershipId, status: { $in: ['active', 'suspended'] }, companyRole: 'staff' },
      {
        $set: {
          permissions: validatedPermissions,
          updatedBy: actorUser._id,
        },
      },
      { session }
    );
    if (!updated) {
      throw new MembershipError('Membership permission update conflict.', 409, 'MEMBERSHIP_CONFLICT');
    }

    const historyRepo = createTenantRepository(MembershipHistory, companyId);
    await historyRepo.create(
      {
        membershipId: existing._id,
        targetUserId: existing.userId._id || existing.userId,
        actorUserId: actorUser._id,
        actorNameSnapshot: actorUser.fullName || '',
        actorEmailSnapshot: actorUser.email || '',
        eventType: 'permissions_updated',
        previousStatus: existing.status,
        newStatus: existing.status,
        previousPermissions: existing.permissions || [],
        newPermissions: validatedPermissions,
        reason: 'Updated Staff membership permissions',
      },
      { session }
    );

    await createAccountNotification(
      {
        recipientUserId: existing.userId._id || existing.userId,
        companyId,
        title: 'Permissions Updated',
        message: `Your assigned permissions at ${company.companyName} were updated.`,
        type: 'info',
        dedupKey: `perm-upd:${existing._id}:${Date.now()}`,
      },
      session
    );

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'STAFF_PERMISSIONS_UPDATED',
      moduleName: 'staff',
      description: `Updated permissions for ${existing.employeeId || String(existing._id)}`,
      targetId: existing._id,
      metadata: {
        employeeId: existing.employeeId,
        previousCount: (existing.permissions || []).length,
        newPermissions: validatedPermissions,
      },
      session,
    });

    const populated = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    return serializeMember(populated, company);
  });
}

async function suspendMember({ companyId, membershipId, actorUser, reason }) {
  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company || company.status !== 'active') {
    throw new MembershipError('Active company workspace is required.', 403, 'COMPANY_SUSPENDED');
  }

  return runInTransaction(async (session) => {
    await assertActiveCompanyWriteFence(companyId, session);
    const memberRepo = createTenantRepository(Membership, companyId);
    const existing = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    if (!existing) {
      throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
    }

    await assertTargetNotProtectedOwner({ company, targetMembership: existing, session });

    if (existing.status !== 'active') {
      throw new MembershipError(
        `Cannot suspend a membership with status '${existing.status}'. Only active memberships can be suspended.`,
        409,
        'INVALID_MEMBERSHIP_TRANSITION'
      );
    }

    const now = new Date();
    const updated = await memberRepo.findOneAndUpdate(
      { _id: membershipId, status: 'active', companyRole: 'staff' },
      {
        $set: {
          status: 'suspended',
          suspendedAt: now,
          suspendedBy: actorUser._id,
          suspensionReason: reason,
          statusReason: reason,
          updatedBy: actorUser._id,
        },
      },
      { session }
    );
    if (!updated) {
      throw new MembershipError('Membership state changed concurrently. Please refresh.', 409, 'MEMBERSHIP_CONFLICT');
    }

    const targetUserId = existing.userId._id || existing.userId;
    await Session.updateMany(
      { user: targetUserId, activeCompanyId: companyId, revokedAt: null },
      { $set: { activeCompanyId: null, activeMembershipId: null } },
      { session }
    );

    const historyRepo = createTenantRepository(MembershipHistory, companyId);
    await historyRepo.create(
      {
        membershipId: existing._id,
        targetUserId,
        actorUserId: actorUser._id,
        actorNameSnapshot: actorUser.fullName || '',
        actorEmailSnapshot: actorUser.email || '',
        eventType: 'membership_suspended',
        previousStatus: 'active',
        newStatus: 'suspended',
        reason,
      },
      { session }
    );

    await createAccountNotification(
      {
        recipientUserId: targetUserId,
        companyId,
        title: 'Membership Suspended',
        message: `Your membership at ${company.companyName} was suspended.`,
        type: 'warning',
        dedupKey: `mem-susp:${existing._id}:${now.getTime()}`,
      },
      session
    );

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'STAFF_MEMBERSHIP_SUSPENDED',
      moduleName: 'staff',
      description: `Suspended Staff membership ${existing.employeeId || String(existing._id)}`,
      targetId: existing._id,
      metadata: { employeeId: existing.employeeId, reason },
      session,
    });

    const populated = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    return serializeMember(populated, company);
  });
}

async function reactivateMember({ companyId, membershipId, actorUser, reason = '' }) {
  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company || company.status !== 'active') {
    throw new MembershipError(
      'Cannot reactivate employees while the company workspace is not active.',
      403,
      'COMPANY_SUSPENDED'
    );
  }

  return runInTransaction(async (session) => {
    await assertActiveCompanyWriteFence(companyId, session);
    const memberRepo = createTenantRepository(Membership, companyId);
    const existing = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt isActive accountStatus' },
      session,
      lean: true,
    });
    if (!existing) {
      throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
    }

    if (existing.status !== 'suspended') {
      throw new MembershipError(
        existing.status === 'revoked'
          ? 'Removed memberships cannot be reactivated directly. The Staff member must submit a new connection request.'
          : 'Membership is already active.',
        409,
        'INVALID_MEMBERSHIP_TRANSITION'
      );
    }

    const targetUser = existing.userId;
    if (!targetUser || !targetUser.isActive || targetUser.accountStatus === 'suspended' || !targetUser.emailVerifiedAt) {
      throw new MembershipError(
        'Cannot reactivate: the Staff member personal account is disabled or unverified.',
        409,
        'STAFF_ACCOUNT_INELIGIBLE'
      );
    }

    const conflictingActive = await Membership.findOne({
      userId: targetUser._id,
      status: 'active',
      _id: { $ne: existing._id },
    })
      .select('_id')
      .session(session)
      .lean();
    if (conflictingActive) {
      throw new MembershipError(
        'Staff user already has another active company membership.',
        409,
        'ACTIVE_MEMBERSHIP_EXISTS'
      );
    }

    // Re-validate and retain only valid staff-assignable permissions
    const safePermissions = (existing.permissions || []).filter((p) => STAFF_ASSIGNABLE_SET.has(p));

    const updated = await memberRepo.findOneAndUpdate(
      { _id: membershipId, status: 'suspended', companyRole: 'staff' },
      {
        $set: {
          status: 'active',
          permissions: safePermissions,
          suspendedAt: null,
          suspendedBy: null,
          suspensionReason: '',
          statusReason: '',
          updatedBy: actorUser._id,
        },
      },
      { session }
    );
    if (!updated) {
      throw new MembershipError('Membership reactivation conflict. Please refresh.', 409, 'MEMBERSHIP_CONFLICT');
    }

    const historyRepo = createTenantRepository(MembershipHistory, companyId);
    await historyRepo.create(
      {
        membershipId: existing._id,
        targetUserId: targetUser._id,
        actorUserId: actorUser._id,
        actorNameSnapshot: actorUser.fullName || '',
        actorEmailSnapshot: actorUser.email || '',
        eventType: 'membership_reactivated',
        previousStatus: 'suspended',
        newStatus: 'active',
        previousPermissions: existing.permissions || [],
        newPermissions: safePermissions,
        reason: reason || 'Membership reactivated by Company Admin',
      },
      { session }
    );

    await createAccountNotification(
      {
        recipientUserId: targetUser._id,
        companyId,
        title: 'Membership Reactivated',
        message: `Your membership at ${company.companyName} has been reactivated.`,
        type: 'success',
        dedupKey: `mem-react:${existing._id}:${Date.now()}`,
      },
      session
    );

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'STAFF_MEMBERSHIP_REACTIVATED',
      moduleName: 'staff',
      description: `Reactivated Staff membership ${existing.employeeId || String(existing._id)}`,
      targetId: existing._id,
      metadata: { employeeId: existing.employeeId },
      session,
    });

    const populated = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    return serializeMember(populated, company);
  });
}

async function removeMember({ companyId, membershipId, actorUser, reason }) {
  const company = await Company.findById(companyId).select('companyName ownerUserId status').lean();
  if (!company || company.status !== 'active') {
    throw new MembershipError('Active company workspace is required.', 403, 'COMPANY_SUSPENDED');
  }

  return runInTransaction(async (session) => {
    await assertActiveCompanyWriteFence(companyId, session);
    const memberRepo = createTenantRepository(Membership, companyId);
    const existing = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    if (!existing) {
      throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
    }

    await assertTargetNotProtectedOwner({ company, targetMembership: existing, session });

    if (existing.status === 'revoked') {
      throw new MembershipError('Membership has already been removed.', 409, 'INVALID_MEMBERSHIP_TRANSITION');
    }

    const now = new Date();
    const updated = await memberRepo.findOneAndUpdate(
      { _id: membershipId, status: { $in: ['active', 'suspended'] }, companyRole: 'staff' },
      {
        $set: {
          status: 'revoked',
          revokedAt: now,
          removedAt: now,
          removedBy: actorUser._id,
          removalReason: reason,
          removalType: 'admin_removed',
          statusReason: reason,
          updatedBy: actorUser._id,
        },
      },
      { session }
    );
    if (!updated) {
      throw new MembershipError('Membership removal conflict. Please refresh.', 409, 'MEMBERSHIP_CONFLICT');
    }

    const targetUserId = existing.userId._id || existing.userId;
    await Session.updateMany(
      { user: targetUserId, activeCompanyId: companyId, revokedAt: null },
      { $set: { activeCompanyId: null, activeMembershipId: null } },
      { session }
    );

    const historyRepo = createTenantRepository(MembershipHistory, companyId);
    await historyRepo.create(
      {
        membershipId: existing._id,
        targetUserId,
        actorUserId: actorUser._id,
        actorNameSnapshot: actorUser.fullName || '',
        actorEmailSnapshot: actorUser.email || '',
        eventType: 'membership_removed',
        previousStatus: existing.status,
        newStatus: 'revoked',
        reason,
      },
      { session }
    );

    await createAccountNotification(
      {
        recipientUserId: targetUserId,
        companyId,
        title: 'Removed from Company',
        message: `Your membership at ${company.companyName} was removed by an administrator.`,
        type: 'warning',
        dedupKey: `mem-rem:${existing._id}:${now.getTime()}`,
      },
      session
    );

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'STAFF_MEMBERSHIP_REMOVED',
      moduleName: 'staff',
      description: `Removed Staff membership ${existing.employeeId || String(existing._id)}`,
      targetId: existing._id,
      metadata: { employeeId: existing.employeeId, reason },
      session,
    });

    const populated = await memberRepo.findById(membershipId, {
      populate: { path: 'userId', select: 'fullName email emailVerifiedAt' },
      session,
      lean: true,
    });
    return serializeMember(populated, company);
  });
}

async function getMemberHistory(companyId, membershipId) {
  const memberRepo = createTenantRepository(Membership, companyId);
  const exists = await memberRepo.exists({ _id: membershipId });
  if (!exists) {
    throw new MembershipError('Employee membership not found.', 404, 'MEMBERSHIP_NOT_FOUND');
  }
  const historyRepo = createTenantRepository(MembershipHistory, companyId);
  const rows = await historyRepo.find(
    { membershipId },
    {
      populate: { path: 'actorUserId', select: 'fullName email' },
      sort: { createdAt: -1 },
      limit: 50,
      lean: true,
    }
  );
  return rows.map(serializeHistoryItem);
}

async function getStaffMembershipForUser(userId) {
  let membership = await Membership.findOne({ userId, status: 'active' }).lean();
  if (!membership) {
    membership = await Membership.findOne({ userId })
      .sort({ updatedAt: -1 })
      .lean();
  }
  if (!membership) {
    return null;
  }
  const company = await Company.findById(membership.companyId).select('companyName publicCompanyId status ownerUserId').lean();
  return {
    id: String(membership._id),
    membershipId: String(membership._id),
    companyId: String(membership.companyId),
    companyName: company?.companyName || '',
    publicCompanyId: company?.publicCompanyId || '',
    companyStatus: company?.status || null,
    employeeId: membership.employeeId || '',
    designation: membership.designation || '',
    department: membership.department || '',
    companyRole: membership.companyRole,
    isOwner: Boolean(company?.ownerUserId && String(company.ownerUserId) === String(userId)),
    status: membership.status,
    permissions:
      membership.companyRole === 'company_admin'
        ? [...PERMISSION_VOCABULARY]
        : (membership.permissions || []).filter((p) => STAFF_ASSIGNABLE_SET.has(p)),
    joinedAt: membership.joinedAt || membership.createdAt,
    suspendedAt: membership.suspendedAt || null,
    suspensionReason: membership.suspensionReason || '',
    removedAt: membership.removedAt || membership.revokedAt || null,
    removalReason: membership.removalReason || '',
    removalType: membership.removalType || '',
  };
}

async function leaveCompanyAsStaff({ userId, currentPassword, reason = '' }) {
  const user = await User.findById(userId).select('+password');
  if (!user || !user.isActive || user.accountStatus === 'suspended') {
    throw new MembershipError('Account is inactive.', 403, 'ACCOUNT_DISABLED');
  }

  const passwordValid = await user.comparePassword(currentPassword);
  if (!passwordValid) {
    throw new MembershipError('Incorrect current password.', 401, 'INVALID_PASSWORD');
  }

  return runInTransaction(async (session) => {
    const activeMembership = await Membership.findOne({ userId: user._id, status: 'active' })
      .session(session)
      .lean();
    if (!activeMembership) {
      throw new MembershipError('You do not have an active company membership.', 409, 'NO_ACTIVE_MEMBERSHIP');
    }

    const company = await Company.findById(activeMembership.companyId)
      .select('companyName ownerUserId status')
      .session(session)
      .lean();
    if (!company) {
      throw new MembershipError('Company not found.', 404, 'COMPANY_NOT_FOUND');
    }

    if (
      (company.ownerUserId && String(company.ownerUserId) === String(user._id)) ||
      activeMembership.companyRole === 'company_admin'
    ) {
      throw new MembershipError(
        'Company owners and administrators cannot abandon their company through voluntary Staff departure.',
        403,
        'OWNER_CANNOT_LEAVE'
      );
    }

    const now = new Date();
    const memberRepo = createTenantRepository(Membership, company._id);
    const updated = await memberRepo.findOneAndUpdate(
      { _id: activeMembership._id, status: 'active', companyRole: 'staff' },
      {
        $set: {
          status: 'revoked',
          revokedAt: now,
          removedAt: now,
          removedBy: user._id,
          removalReason: reason || 'Voluntary departure by Staff member',
          removalType: 'voluntary_departure',
          statusReason: reason || 'Voluntary departure',
          updatedBy: user._id,
        },
      },
      { session }
    );
    if (!updated) {
      throw new MembershipError('Membership state changed concurrently.', 409, 'MEMBERSHIP_CONFLICT');
    }

    await Session.updateMany(
      { user: user._id, activeCompanyId: company._id, revokedAt: null },
      { $set: { activeCompanyId: null, activeMembershipId: null } },
      { session }
    );

    const historyRepo = createTenantRepository(MembershipHistory, company._id);
    await historyRepo.create(
      {
        membershipId: activeMembership._id,
        targetUserId: user._id,
        actorUserId: user._id,
        actorNameSnapshot: user.fullName || '',
        actorEmailSnapshot: user.email || '',
        eventType: 'staff_departed',
        previousStatus: 'active',
        newStatus: 'revoked',
        reason: reason || 'Voluntary departure by Staff member',
      },
      { session }
    );

    if (company.ownerUserId) {
      await createAccountNotification(
        {
          recipientUserId: company.ownerUserId,
          companyId: company._id,
          title: 'Staff Member Left Company',
          message: `${user.fullName} (${activeMembership.employeeId || 'Staff'}) left ${company.companyName}.`,
          type: 'info',
          dedupKey: `staff-left:${activeMembership._id}:${now.getTime()}`,
        },
        session
      );
    }

    await logSecurityEvent({
      actor: user,
      companyId: company._id,
      action: 'STAFF_VOLUNTARY_DEPARTURE',
      moduleName: 'staff',
      description: `Staff ${user.email} voluntarily departed ${company.companyName}`,
      targetId: activeMembership._id,
      metadata: { employeeId: activeMembership.employeeId },
      session,
    });

    return {
      leftCompanyName: company.companyName,
      employeeId: activeMembership.employeeId || '',
      leftAt: now,
    };
  });
}

module.exports = {
  MembershipError,
  listCompanyMembers,
  getCompanyMemberById,
  updateMemberProfile,
  updateMemberPermissions,
  suspendMember,
  reactivateMember,
  removeMember,
  getMemberHistory,
  getStaffMembershipForUser,
  leaveCompanyAsStaff,
};
