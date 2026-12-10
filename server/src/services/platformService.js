const mongoose = require('mongoose');
const Company = require('../models/Company');
const User = require('../models/User');
const Membership = require('../models/Membership');
const CompanyInvite = require('../models/CompanyInvite');
const ConnectionRequest = require('../models/ConnectionRequest');
const Session = require('../models/Session');
const ActivityLog = require('../models/ActivityLog');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const PlatformSetting = require('../models/PlatformSetting');
const AppError = require('../utils/appError');
const { runInTransaction } = require('../utils/transaction');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { buildSort } = require('../utils/queryHelpers');
const { createPlatformNotification, createPersonalNotification } = require('./notificationService');
const pkg = require('../../package.json');

const SECURITY_ACTIONS = [
  'LOGIN_FAILED',
  'ACCOUNT_LOCKED',
  'MFA_VERIFICATION_FAILED',
  'MFA_ENROLLMENT_REQUIRED_DENIAL',
  'MFA_VERIFICATION_REQUIRED_DENIAL',
  'PLATFORM_ACCESS_DENIED',
  'UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT',
  'PERMISSION_DENIED',
  'REFRESH_TOKEN_REUSE_DETECTED',
  'SESSION_REVOKED',
  'PASSWORD_CHANGED',
  'USER_SUSPENDED',
  'USER_REACTIVATED',
  'COMPANY_SUSPENDED',
  'COMPANY_REACTIVATED',
  'COMPANY_SUSPENDED_DENIAL',
  'AUTHORIZATION_FAILED',
];

function resolveDateRangeStart(range = '30d') {
  const now = new Date();
  if (range === '7d' || range === '7days') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (range === '90d' || range === '90days') {
    return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  }
  if (range === 'all' || range === 'all_time') {
    return null;
  }
  return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
}

async function recordPlatformAudit({
  actor,
  action,
  targetType,
  targetId = null,
  companyId = null,
  status = 'success',
  ipAddress = null,
  userAgent = null,
  metadata = {},
  session = null,
}) {
  const doc = {
    actorUserId: actor._id,
    actorRole: 'super_admin',
    action,
    targetType,
    targetId: targetId ? String(targetId) : null,
    companyId: companyId || null,
    status,
    ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
    userAgent: userAgent ? String(userAgent).slice(0, 256) : null,
    metadata,
  };
  if (session) {
    await PlatformAuditLog.create([doc], { session });
  } else {
    await PlatformAuditLog.create(doc);
  }
}

async function getSystemHealthSummary() {
  const readyState = mongoose.connection.readyState;
  let dbConnected = readyState === 1;
  let dbLatencyMs = null;

  if (dbConnected && mongoose.connection.db) {
    const start = Date.now();
    try {
      await mongoose.connection.db.admin().ping();
      dbLatencyMs = Date.now() - start;
    } catch {
      dbConnected = false;
    }
  }

  const emailTransport = (process.env.EMAIL_TRANSPORT || '').toLowerCase();
  const hasBrevoKey = Boolean(process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim());
  const emailStatus =
    emailTransport === 'test'
      ? 'test_transport'
      : hasBrevoKey
        ? 'configured_unverified'
        : 'unconfigured';

  const apiStatus = dbConnected ? 'healthy' : 'degraded';

  return {
    apiStatus,
    database: {
      status: dbConnected ? 'healthy' : 'unavailable',
      connected: dbConnected,
      readyState,
      latencyMs: dbLatencyMs,
    },
    emailProvider: {
      provider: emailTransport === 'test' ? 'Test Outbox' : 'Brevo HTTPS API',
      status: emailStatus,
    },
    application: {
      name: 'InventIQ Platform',
      version: pkg.version || '3.0.0',
      environment: process.env.APP_ENV || process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.floor(process.uptime()),
      checkedAt: new Date().toISOString(),
    },
  };
}

async function getPlatformDashboard(range = '30d') {
  const now = new Date();
  const startDate = resolveDateRangeStart(range);
  const dateFilter = startDate ? { createdAt: { $gte: startDate } } : {};

  const [
    companyCounts,
    userCounts,
    connectedStaffIds,
    pendingRequestsCount,
    activeSessionsCount,
    recentCompanies,
    recentAuditLogs,
    securityAlertsCount,
    companyTrendAgg,
    userTrendAgg,
    health,
    superAdminDoc,
  ] = await Promise.all([
    Company.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          archived: { $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] } },
        },
      },
    ]),
    User.aggregate([
      { $match: { platformRole: { $ne: 'super_admin' } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          companyAdmins: { $sum: { $cond: [{ $eq: ['$accountType', 'company_admin'] }, 1, 0] } },
          staff: { $sum: { $cond: [{ $eq: ['$accountType', 'staff'] }, 1, 0] } },
          verified: { $sum: { $cond: [{ $ne: ['$emailVerifiedAt', null] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$accountStatus', 'suspended'] }, 1, 0] } },
        },
      },
    ]),
    Membership.distinct('userId', { companyRole: 'staff', status: 'active' }),
    ConnectionRequest.countDocuments({ status: 'pending', expiresAt: { $gt: now } }),
    Session.countDocuments({ revokedAt: null, expiresAt: { $gt: now } }),
    Company.find({})
      .select('companyName publicCompanyId businessCategory status ownerUserId createdAt')
      .populate('ownerUserId', 'fullName email')
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .lean(),
    PlatformAuditLog.find({})
      .populate('actorUserId', 'fullName email')
      .populate('companyId', 'companyName publicCompanyId')
      .sort({ createdAt: -1, _id: -1 })
      .limit(8)
      .lean(),
    ActivityLog.countDocuments({
      action: { $in: ['REFRESH_TOKEN_REUSE_DETECTED', 'ACCOUNT_LOCKED', 'UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT', 'PLATFORM_ACCESS_DENIED'] },
      createdAt: { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
    }),
    Company.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    User.aggregate([
      { $match: { platformRole: { $ne: 'super_admin' }, ...dateFilter } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    getSystemHealthSummary(),
    User.findOne({ platformRole: 'super_admin' }).select('mfaRecoveryCodeHashes').lean(),
  ]);

  const recentCompanyIds = recentCompanies.map((c) => c._id);
  const memCounts = recentCompanyIds.length
    ? await Membership.aggregate([
        { $match: { companyId: { $in: recentCompanyIds }, status: { $ne: 'revoked' } } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ])
    : [];
  const memCountMap = new Map(memCounts.map((m) => [String(m._id), m.count]));

  const cStats = companyCounts[0] || { total: 0, active: 0, suspended: 0, pending: 0, archived: 0 };
  const uStats = userCounts[0] || { total: 0, companyAdmins: 0, staff: 0, verified: 0, suspended: 0 };
  const connectedStaffCount = connectedStaffIds.length;
  const unconnectedStaffCount = Math.max(0, uStats.staff - connectedStaffCount);

  const dateMap = new Map();
  for (const row of companyTrendAgg) {
    dateMap.set(row._id, { date: row._id, companies: row.count, users: 0 });
  }
  for (const row of userTrendAgg) {
    const existing = dateMap.get(row._id) || { date: row._id, companies: 0, users: 0 };
    existing.users = row.count;
    dateMap.set(row._id, existing);
  }
  const registrationTrend = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const attentionItems = [];
  if (cStats.suspended > 0) {
    attentionItems.push({
      id: 'suspended-companies',
      severity: 'warning',
      title: `${cStats.suspended} suspended ${cStats.suspended === 1 ? 'company' : 'companies'}`,
      description: 'Review suspended workspaces and platform audit records.',
      link: '/platform/companies?status=suspended',
    });
  }
  if (uStats.suspended > 0) {
    attentionItems.push({
      id: 'suspended-users',
      severity: 'warning',
      title: `${uStats.suspended} suspended user ${uStats.suspended === 1 ? 'account' : 'accounts'}`,
      description: 'Accounts currently restricted from platform sign-in.',
      link: '/platform/users?accountStatus=suspended',
    });
  }
  if (securityAlertsCount > 0) {
    attentionItems.push({
      id: 'security-events',
      severity: 'high',
      title: `${securityAlertsCount} high-priority security ${securityAlertsCount === 1 ? 'event' : 'events'} (7d)`,
      description: 'Token replay, lockout, or unauthorized access attempts logged.',
      link: '/platform/security',
    });
  }
  if (!health.database.connected) {
    attentionItems.push({
      id: 'db-unavailable',
      severity: 'critical',
      title: 'Database connectivity degraded',
      description: 'MongoDB primary connection is not ready.',
      link: '/platform/system-health',
    });
  }
  const remainingRecoveryCodes = Array.isArray(superAdminDoc?.mfaRecoveryCodeHashes)
    ? superAdminDoc.mfaRecoveryCodeHashes.filter((r) => !r?.usedAt).length
    : null;
  if (remainingRecoveryCodes === 0) {
    attentionItems.push({
      id: 'no-recovery-codes',
      severity: 'critical',
      title: 'No remaining MFA recovery codes',
      description: 'Regenerate single-use recovery codes in Account Security immediately.',
      link: '/platform/profile',
    });
  }

  return {
    range,
    kpis: {
      totalCompanies: cStats.total,
      activeCompanies: cStats.active,
      suspendedCompanies: cStats.suspended,
      pendingCompanies: cStats.pending,
      archivedCompanies: cStats.archived,
      totalUsers: uStats.total,
      companyAdmins: uStats.companyAdmins,
      staffAccounts: uStats.staff,
      connectedStaff: connectedStaffCount,
      unconnectedStaff: unconnectedStaffCount,
      verifiedUsers: uStats.verified,
      suspendedUsers: uStats.suspended,
      pendingConnectionRequests: pendingRequestsCount,
      activeSessions: activeSessionsCount,
    },
    charts: {
      registrationTrend,
      accountDistribution: [
        { name: 'Company Admins', value: uStats.companyAdmins },
        { name: 'Connected Staff', value: connectedStaffCount },
        { name: 'Unconnected Staff', value: unconnectedStaffCount },
      ],
      companyStatusDistribution: [
        { name: 'Active', value: cStats.active },
        { name: 'Suspended', value: cStats.suspended },
        { name: 'Pending', value: cStats.pending },
        { name: 'Archived', value: cStats.archived },
      ],
    },
    recentCompanies: recentCompanies.map((c) => ({
      id: String(c._id),
      companyName: c.companyName,
      publicCompanyId: c.publicCompanyId,
      businessCategory: c.businessCategory,
      status: c.status,
      ownerName: c.ownerUserId?.fullName || '—',
      ownerEmail: c.ownerUserId?.email || '',
      membershipCount: memCountMap.get(String(c._id)) || 0,
      createdAt: c.createdAt,
    })),
    recentActivity: recentAuditLogs.map((a) => ({
      id: String(a._id),
      action: a.action,
      targetType: a.targetType,
      targetId: a.targetId,
      status: a.status,
      actorName: a.actorUserId?.fullName || 'Super Admin',
      companyName: a.companyId?.companyName || null,
      createdAt: a.createdAt,
    })),
    attentionItems,
    systemHealth: health,
  };
}

async function listCompanies(queryParams = {}) {
  const { page, limit, skip } = parsePagination(queryParams, { defaultLimit: 12, maxLimit: 50 });
  const { search, status, startDate, endDate, sortBy, sortOrder } = queryParams;

  const filter = {};
  if (status && ['pending', 'active', 'suspended', 'archived'].includes(status)) {
    filter.status = status;
  }
  if (search && String(search).trim() !== '') {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ companyName: regex }, { publicCompanyId: regex }, { businessEmail: regex }];
  }
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) {
      const sd = new Date(startDate);
      if (!Number.isNaN(sd.getTime())) filter.createdAt.$gte = sd;
    }
    if (endDate) {
      const ed = new Date(endDate);
      if (!Number.isNaN(ed.getTime())) {
        ed.setUTCHours(23, 59, 59, 999);
        filter.createdAt.$lte = ed;
      }
    }
    if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
  }

  const sort = buildSort(sortBy, sortOrder, ['companyName', 'status', 'createdAt'], { createdAt: -1, _id: -1 });

  const [companies, total] = await Promise.all([
    Company.find(filter)
      .select('companyName publicCompanyId businessCategory businessEmail status ownerUserId suspendedAt suspendedReason createdAt')
      .populate('ownerUserId', 'fullName email accountStatus')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Company.countDocuments(filter),
  ]);

  const companyIds = companies.map((c) => c._id);
  const memCounts = companyIds.length
    ? await Membership.aggregate([
        { $match: { companyId: { $in: companyIds }, status: { $ne: 'revoked' } } },
        { $group: { _id: '$companyId', total: { $sum: 1 }, active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } },
      ])
    : [];
  const countMap = new Map(memCounts.map((m) => [String(m._id), m]));

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    items: companies.map((c) => {
      const counts = countMap.get(String(c._id)) || { total: 0, active: 0 };
      return {
        id: String(c._id),
        companyName: c.companyName,
        publicCompanyId: c.publicCompanyId,
        businessCategory: c.businessCategory,
        businessEmail: c.businessEmail || '',
        status: c.status,
        owner: c.ownerUserId
          ? {
              id: String(c.ownerUserId._id),
              fullName: c.ownerUserId.fullName,
              email: c.ownerUserId.email,
              accountStatus: c.ownerUserId.accountStatus,
            }
          : null,
        employeeCount: counts.total,
        activeEmployeeCount: counts.active,
        suspendedAt: c.suspendedAt || null,
        suspendedReason: c.suspendedReason || '',
        createdAt: c.createdAt,
      };
    }),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
}

async function getCompanyDetails(companyId) {
  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    throw new AppError('Invalid company ID format.', 400);
  }
  const company = await Company.findById(companyId)
    .select(
      'companyName legalBusinessName publicCompanyId businessCategory businessEmail businessPhone address gstNumber status onboardingStatus ownerUserId suspendedAt suspendedReason suspendedReasonCategory internalSuspensionNote suspendedBy reactivatedAt reactivatedBy reactivationReason lastActivityAt createdAt updatedAt'
    )
    .populate('ownerUserId', 'fullName email phone accountStatus emailVerifiedAt')
    .populate('suspendedBy', 'fullName email')
    .populate('reactivatedBy', 'fullName email')
    .lean();

  if (!company) {
    throw new AppError('Company not found.', 404);
  }

  const [memAgg, pendingRequestsCount, auditLogs] = await Promise.all([
    Membership.aggregate([
      { $match: { companyId: company._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          activeEmployees: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'active'] }, { $eq: ['$companyRole', 'staff'] }] }, 1, 0] } },
          suspendedEmployees: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'suspended'] }, { $eq: ['$companyRole', 'staff'] }] }, 1, 0] } },
          removedEmployees: { $sum: { $cond: [{ $eq: ['$status', 'revoked'] }, 1, 0] } },
          adminCount: { $sum: { $cond: [{ $eq: ['$companyRole', 'company_admin'] }, 1, 0] } },
        },
      },
    ]),
    ConnectionRequest.countDocuments({ companyId: company._id, status: 'pending', expiresAt: { $gt: new Date() } }),
    PlatformAuditLog.find({ companyId: company._id })
      .populate('actorUserId', 'fullName email')
      .sort({ createdAt: -1, _id: -1 })
      .limit(20)
      .lean(),
  ]);

  const m = memAgg[0] || { total: 0, activeEmployees: 0, suspendedEmployees: 0, removedEmployees: 0, adminCount: 0 };

  return {
    company: {
      id: String(company._id),
      companyName: company.companyName,
      legalBusinessName: company.legalBusinessName || '',
      publicCompanyId: company.publicCompanyId,
      businessCategory: company.businessCategory,
      businessEmail: company.businessEmail || '',
      businessPhone: company.businessPhone || '',
      address: company.address || {},
      gstNumber: company.gstNumber || '',
      status: company.status,
      onboardingStatus: company.onboardingStatus,
      suspendedAt: company.suspendedAt || null,
      suspendedReason: company.suspendedReason || '',
      suspendedReasonCategory: company.suspendedReasonCategory || '',
      internalSuspensionNote: company.internalSuspensionNote || '',
      suspendedBy: company.suspendedBy ? { fullName: company.suspendedBy.fullName, email: company.suspendedBy.email } : null,
      reactivatedAt: company.reactivatedAt || null,
      reactivationReason: company.reactivationReason || '',
      reactivatedBy: company.reactivatedBy ? { fullName: company.reactivatedBy.fullName, email: company.reactivatedBy.email } : null,
      lastActivityAt: company.lastActivityAt || null,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
    },
    owner: company.ownerUserId
      ? {
          id: String(company.ownerUserId._id),
          fullName: company.ownerUserId.fullName,
          email: company.ownerUserId.email,
          phone: company.ownerUserId.phone || '',
          accountStatus: company.ownerUserId.accountStatus,
          emailVerifiedAt: company.ownerUserId.emailVerifiedAt || null,
        }
      : null,
    membershipSummary: {
      totalMemberships: m.total,
      activeEmployees: m.activeEmployees,
      suspendedEmployees: m.suspendedEmployees,
      removedEmployees: m.removedEmployees,
      companyAdmins: m.adminCount,
      pendingConnectionRequests: pendingRequestsCount,
    },
    auditHistory: auditLogs.map((a) => ({
      id: String(a._id),
      action: a.action,
      status: a.status,
      actorName: a.actorUserId?.fullName || 'Super Admin',
      metadata: a.metadata || {},
      createdAt: a.createdAt,
    })),
  };
}

async function suspendCompany({
  companyId,
  reason,
  reasonCategory = 'administrative_restriction',
  internalNote = '',
  actor,
  ipAddress,
  userAgent,
}) {
  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    throw new AppError('Invalid company ID format.', 400);
  }
  await runInTransaction(async (session) => {
    const company = await Company.findById(companyId).session(session);
    if (!company) {
      throw new AppError('Company not found.', 404);
    }
    if (company.status === 'archived') {
      throw new AppError('Archived companies cannot be suspended.', 409);
    }
    if (company.status === 'suspended') {
      throw new AppError('Company is already suspended.', 409);
    }

    const now = new Date();
    const nextAuthVersion = (company.authVersion || 1) + 1;
    company.status = 'suspended';
    company.suspendedAt = now;
    company.suspendedReason = reason;
    company.suspendedReasonCategory = reasonCategory || 'administrative_restriction';
    company.internalSuspensionNote = internalNote || '';
    company.suspendedBy = actor._id;
    company.authVersion = nextAuthVersion;
    await company.save({ session });

    // Revoke active Company Connection IDs so no new connection requests can use them
    const inviteRes = await CompanyInvite.updateMany(
      { companyId: company._id, status: 'active' },
      { $set: { status: 'revoked', revokedAt: now, revokedBy: actor._id, revokedReason: 'company_suspended' } },
      { session }
    );

    // Expire pending connection requests while preserving historical request records
    const reqRes = await ConnectionRequest.updateMany(
      { companyId: company._id, status: 'pending' },
      { $set: { status: 'expired', expiredAt: now } },
      { session }
    );

    // Clear active company tenant context from live sessions without deleting company records
    await Session.updateMany(
      { activeCompanyId: company._id, revokedAt: null },
      { $set: { activeCompanyId: null, activeMembershipId: null } },
      { session }
    );

    // Notify active members with user-safe reason only (never expose internalNote)
    const activeMembers = await Membership.find({ companyId: company._id, status: 'active' })
      .select('userId companyRole')
      .session(session)
      .lean();

    for (const member of activeMembers) {
      await createPersonalNotification(
        {
          recipientUserId: member.userId,
          scope: 'account',
          category: 'workspace_management',
          type: 'warning',
          priority: 'high',
          title: 'Company Workspace Suspended',
          message: `${company.companyName} workspace is temporarily unavailable: ${reason}`,
          targetPath: '/workspace-status',
          dedupKey: `company-suspended:${company._id}:v${nextAuthVersion}:${member.userId}`,
          createdBy: actor._id,
        },
        session
      );
    }

    await recordPlatformAudit({
      actor,
      action: 'COMPANY_SUSPENDED',
      targetType: 'company',
      targetId: company._id,
      companyId: company._id,
      ipAddress,
      userAgent,
      metadata: {
        companyName: company.companyName,
        publicCompanyId: company.publicCompanyId,
        reason,
        reasonCategory: company.suspendedReasonCategory,
        hasInternalNote: Boolean(internalNote),
        revokedInvitesCount: inviteRes?.modifiedCount || 0,
        expiredRequestsCount: reqRes?.modifiedCount || 0,
      },
      session,
    });

    await createPlatformNotification(
      {
        title: 'Company Workspace Suspended',
        message: `${company.companyName} (${company.publicCompanyId || ''}) was suspended.`,
        type: 'warning',
        priority: 'high',
        module: 'platform',
        targetPath: `/platform/companies/${company._id}`,
        dedupKey: `platform-company-suspended:${company._id}:v${nextAuthVersion}`,
        createdBy: actor._id,
      },
      session
    );
  });

  return getCompanyDetails(companyId);
}

async function reactivateCompany({ companyId, reason = '', actor, ipAddress, userAgent }) {
  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    throw new AppError('Invalid company ID format.', 400);
  }
  await runInTransaction(async (session) => {
    const company = await Company.findById(companyId).session(session);
    if (!company) {
      throw new AppError('Company not found.', 404);
    }
    if (company.status === 'archived') {
      throw new AppError('Archived companies cannot be reactivated.', 409);
    }
    if (company.status !== 'suspended') {
      throw new AppError('Only suspended companies can be reactivated.', 409);
    }

    const now = new Date();
    const nextAuthVersion = (company.authVersion || 1) + 1;
    const effectiveReason = reason || 'Reactivated by platform administrator';
    company.status = 'active';
    company.suspendedAt = null;
    company.suspendedReason = '';
    company.suspendedReasonCategory = '';
    company.internalSuspensionNote = '';
    company.suspendedBy = null;
    company.reactivatedAt = now;
    company.reactivatedBy = actor._id;
    company.reactivationReason = effectiveReason;
    company.authVersion = nextAuthVersion;
    await company.save({ session });

    // Notify eligible active members (never auto-reactivate suspended/removed Staff or disabled users)
    const activeMembers = await Membership.find({ companyId: company._id, status: 'active' })
      .select('userId')
      .session(session)
      .lean();
    const activeMemberUserIds = activeMembers.map((m) => m.userId);
    const eligibleUsers = activeMemberUserIds.length
      ? await User.find({ _id: { $in: activeMemberUserIds }, accountStatus: 'active', isActive: true })
          .select('_id')
          .session(session)
          .lean()
      : [];

    for (const u of eligibleUsers) {
      await createPersonalNotification(
        {
          recipientUserId: u._id,
          scope: 'account',
          category: 'workspace_management',
          type: 'success',
          priority: 'medium',
          title: 'Company Workspace Restored',
          message: `${company.companyName} workspace has been reactivated. You may now resume authorized operations.`,
          targetPath: '/dashboard',
          dedupKey: `company-reactivated:${company._id}:v${nextAuthVersion}:${u._id}`,
          createdBy: actor._id,
        },
        session
      );
    }

    await recordPlatformAudit({
      actor,
      action: 'COMPANY_REACTIVATED',
      targetType: 'company',
      targetId: company._id,
      companyId: company._id,
      ipAddress,
      userAgent,
      metadata: {
        companyName: company.companyName,
        publicCompanyId: company.publicCompanyId,
        reason: effectiveReason,
      },
      session,
    });

    await createPlatformNotification(
      {
        title: 'Company Workspace Reactivated',
        message: `${company.companyName} (${company.publicCompanyId || ''}) was reactivated.`,
        type: 'success',
        priority: 'medium',
        module: 'platform',
        targetPath: `/platform/companies/${company._id}`,
        dedupKey: `platform-company-reactivated:${company._id}:v${nextAuthVersion}`,
        createdBy: actor._id,
      },
      session
    );
  });

  return getCompanyDetails(companyId);
}

async function listUsers(queryParams = {}) {
  const { page, limit, skip } = parsePagination(queryParams, { defaultLimit: 12, maxLimit: 50 });
  const { search, accountType, verified, accountStatus, connectionState, sortBy, sortOrder } = queryParams;

  const filter = { platformRole: { $ne: 'super_admin' } };
  if (accountType && ['company_admin', 'staff'].includes(accountType)) {
    filter.accountType = accountType;
  }
  if (verified === 'true') {
    filter.emailVerifiedAt = { $ne: null };
  } else if (verified === 'false') {
    filter.emailVerifiedAt = null;
  }
  if (accountStatus && ['active', 'suspended'].includes(accountStatus)) {
    filter.accountStatus = accountStatus;
  }
  if (search && String(search).trim() !== '') {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }];
  }

  if (connectionState === 'connected' || connectionState === 'unconnected') {
    const connectedIds = await Membership.distinct('userId', { status: 'active' });
    if (connectionState === 'connected') {
      filter._id = { $in: connectedIds };
    } else {
      filter.accountType = 'staff';
      filter._id = { $nin: connectedIds };
    }
  }

  const sort = buildSort(sortBy, sortOrder, ['fullName', 'email', 'accountStatus', 'createdAt'], { createdAt: -1, _id: -1 });

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('fullName email phone accountType platformRole emailVerifiedAt accountStatus isActive lastLoginAt createdAt')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((u) => u._id);
  const memberships = userIds.length
    ? await Membership.find({ userId: { $in: userIds }, status: { $in: ['active', 'suspended'] } })
        .select('userId companyId companyRole status employeeId')
        .populate('companyId', 'companyName publicCompanyId status')
        .lean()
    : [];
  const memMap = new Map(memberships.map((m) => [String(m.userId), m]));

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    items: users.map((u) => {
      const m = memMap.get(String(u._id));
      return {
        id: String(u._id),
        fullName: u.fullName,
        email: u.email,
        phone: u.phone || '',
        accountType: u.accountType || 'legacy',
        emailVerified: Boolean(u.emailVerifiedAt),
        emailVerifiedAt: u.emailVerifiedAt || null,
        accountStatus: u.accountStatus || (u.isActive ? 'active' : 'suspended'),
        company: m?.companyId
          ? {
              id: String(m.companyId._id),
              companyName: m.companyId.companyName,
              publicCompanyId: m.companyId.publicCompanyId,
              companyRole: m.companyRole,
              membershipStatus: m.status,
              employeeId: m.employeeId,
            }
          : null,
        lastLoginAt: u.lastLoginAt || null,
        createdAt: u.createdAt,
      };
    }),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
}

async function getUserDetails(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid user ID format.', 400);
  }
  const user = await User.findById(userId)
    .select('fullName email phone accountType platformRole emailVerifiedAt accountStatus isActive lastLoginAt passwordChangedAt createdAt updatedAt')
    .lean();
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const now = new Date();
  const [memberships, sessions, securityEvents] = await Promise.all([
    Membership.find({ userId: user._id })
      .select('companyId companyRole employeeId designation status joinedAt removedAt removalReason')
      .populate('companyId', 'companyName publicCompanyId status')
      .sort({ createdAt: -1 })
      .lean(),
    Session.find({ user: user._id })
      .select('platformRoleSnapshot authenticationLevel mfaVerified createdAt lastActivityAt expiresAt revokedAt revokedReason userAgent ipAddress')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    ActivityLog.find({ user: user._id, action: { $in: SECURITY_ACTIONS } })
      .select('action module description createdAt')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const activeMembership = memberships.find((m) => m.status === 'active') || null;

  return {
    user: {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || '',
      platformRole: user.platformRole,
      accountType: user.accountType || 'legacy',
      emailVerified: Boolean(user.emailVerifiedAt),
      emailVerifiedAt: user.emailVerifiedAt || null,
      accountStatus: user.accountStatus || (user.isActive ? 'active' : 'suspended'),
      isActive: Boolean(user.isActive),
      lastLoginAt: user.lastLoginAt || null,
      passwordChangedAt: user.passwordChangedAt || null,
      createdAt: user.createdAt,
    },
    currentMembership: activeMembership
      ? {
          id: String(activeMembership._id),
          companyId: activeMembership.companyId ? String(activeMembership.companyId._id) : null,
          companyName: activeMembership.companyId?.companyName || '—',
          publicCompanyId: activeMembership.companyId?.publicCompanyId || '—',
          companyRole: activeMembership.companyRole,
          employeeId: activeMembership.employeeId,
          designation: activeMembership.designation || '',
          status: activeMembership.status,
          joinedAt: activeMembership.joinedAt,
        }
      : null,
    membershipHistory: memberships.map((m) => ({
      id: String(m._id),
      companyName: m.companyId?.companyName || '—',
      companyRole: m.companyRole,
      employeeId: m.employeeId,
      status: m.status,
      joinedAt: m.joinedAt,
      removedAt: m.removedAt || null,
      removalReason: m.removalReason || '',
    })),
    sessions: sessions.map((s) => ({
      id: String(s._id),
      status: s.revokedAt ? 'revoked' : s.expiresAt <= now ? 'expired' : 'active',
      authenticationLevel: s.authenticationLevel,
      createdAt: s.createdAt,
      lastActivityAt: s.lastActivityAt || s.createdAt,
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt || null,
      revokedReason: s.revokedReason || '',
      userAgent: s.userAgent || '',
      ipAddress: s.ipAddress || '',
    })),
    securityEvents: securityEvents.map((e) => ({
      id: String(e._id),
      action: e.action,
      module: e.module,
      description: e.description,
      createdAt: e.createdAt,
    })),
  };
}

async function suspendUserAccount({ userId, reason, actor, ipAddress, userAgent }) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid user ID format.', 400);
  }
  await runInTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) {
      throw new AppError('User not found.', 404);
    }
    if (user.platformRole === 'super_admin' || String(user._id) === String(actor._id)) {
      throw new AppError('Platform owner account cannot be suspended.', 403, 'OWNER_PROTECTED');
    }
    if (user.accountStatus === 'suspended' && !user.isActive) {
      throw new AppError('User account is already suspended.', 409);
    }

    user.accountStatus = 'suspended';
    user.isActive = false;
    await user.save({ session });

    await Session.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'account_suspended' } },
      { session }
    );

    await recordPlatformAudit({
      actor,
      action: 'USER_SUSPENDED',
      targetType: 'user',
      targetId: user._id,
      ipAddress,
      userAgent,
      metadata: { targetEmail: user.email, reason },
      session,
    });
  });

  return getUserDetails(userId);
}

async function reactivateUserAccount({ userId, reason = '', actor, ipAddress, userAgent }) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid user ID format.', 400);
  }
  await runInTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) {
      throw new AppError('User not found.', 404);
    }
    if (user.platformRole === 'super_admin') {
      throw new AppError('Platform owner account cannot be modified through user management.', 403, 'OWNER_PROTECTED');
    }
    if (user.accountStatus === 'active' && user.isActive) {
      throw new AppError('User account is already active.', 409);
    }

    user.accountStatus = 'active';
    user.isActive = true;
    await user.save({ session });

    await createPersonalNotification(
      {
        recipientUserId: user._id,
        scope: 'account',
        category: 'account_security',
        type: 'success',
        priority: 'medium',
        title: 'Account Access Restored',
        message: 'Your InventIQ personal account has been restored by platform administration.',
        targetPath: '/staff/profile',
        dedupKey: `user-reactivated:${user._id}:${Date.now()}`,
        createdBy: actor._id,
      },
      session
    );

    await recordPlatformAudit({
      actor,
      action: 'USER_REACTIVATED',
      targetType: 'user',
      targetId: user._id,
      ipAddress,
      userAgent,
      metadata: { targetEmail: user.email, reason: reason || 'Reactivated by platform administrator' },
      session,
    });
  });

  return getUserDetails(userId);
}

async function revokeUserSessions({ userId, reason = '', actor, ipAddress, userAgent }) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid user ID format.', 400);
  }
  const user = await User.findById(userId).select('email platformRole').lean();
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  if (user.platformRole === 'super_admin' && String(user._id) === String(actor._id)) {
    throw new AppError('Use Account Security to manage your own Super Admin sessions.', 403, 'OWNER_PROTECTED');
  }

  const result = await Session.updateMany(
    { user: user._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'platform_admin_revoked' } }
  );

  await recordPlatformAudit({
    actor,
    action: 'USER_SESSIONS_REVOKED',
    targetType: 'user',
    targetId: user._id,
    ipAddress,
    userAgent,
    metadata: { targetEmail: user.email, revokedCount: result.modifiedCount || 0, reason },
  });

  return getUserDetails(userId);
}

async function listMemberships(queryParams = {}) {
  const { page, limit, skip } = parsePagination(queryParams, { defaultLimit: 12, maxLimit: 50 });
  const { search, status, companyRole, companyId } = queryParams;

  const filter = {};
  if (status && ['active', 'suspended', 'revoked'].includes(status)) {
    filter.status = status;
  }
  if (companyRole && ['company_admin', 'staff'].includes(companyRole)) {
    filter.companyRole = companyRole;
  }
  if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
    filter.companyId = companyId;
  }

  if (search && String(search).trim() !== '') {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    const [matchingUsers, matchingCompanies] = await Promise.all([
      User.find({ $or: [{ fullName: regex }, { email: regex }] }).select('_id').limit(100).lean(),
      Company.find({ $or: [{ companyName: regex }, { publicCompanyId: regex }] }).select('_id').limit(100).lean(),
    ]);
    filter.$or = [
      { employeeId: regex },
      { userId: { $in: matchingUsers.map((u) => u._id) } },
      { companyId: { $in: matchingCompanies.map((c) => c._id) } },
    ];
  }

  const [memberships, total] = await Promise.all([
    Membership.find(filter)
      .select('companyId userId employeeId companyRole designation status joinedAt removedAt createdAt')
      .populate('userId', 'fullName email accountStatus')
      .populate('companyId', 'companyName publicCompanyId status')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Membership.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    items: memberships.map((m) => ({
      id: String(m._id),
      employeeId: m.employeeId,
      companyRole: m.companyRole,
      designation: m.designation || '',
      status: m.status,
      joinedAt: m.joinedAt,
      removedAt: m.removedAt || null,
      user: m.userId
        ? { id: String(m.userId._id), fullName: m.userId.fullName, email: m.userId.email, accountStatus: m.userId.accountStatus }
        : null,
      company: m.companyId
        ? { id: String(m.companyId._id), companyName: m.companyId.companyName, publicCompanyId: m.companyId.publicCompanyId, status: m.companyId.status }
        : null,
    })),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
}

async function getPlatformAnalytics(range = '30d') {
  const startDate = resolveDateRangeStart(range);
  const dateFilter = startDate ? { createdAt: { $gte: startDate } } : {};

  const [
    companyTrend,
    userTrend,
    requestStats,
    membershipStats,
    userVerifyStats,
    companyStatusStats,
  ] = await Promise.all([
    Company.aggregate([
      { $match: dateFilter },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    User.aggregate([
      { $match: { platformRole: { $ne: 'super_admin' }, ...dateFilter } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          companyAdmins: { $sum: { $cond: [{ $eq: ['$accountType', 'company_admin'] }, 1, 0] } },
          staff: { $sum: { $cond: [{ $eq: ['$accountType', 'staff'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    ConnectionRequest.aggregate([
      { $match: dateFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Membership.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$companyId', activeCount: { $sum: 1 } } },
      { $group: { _id: null, avgMembershipsPerCompany: { $avg: '$activeCount' }, companiesWithActiveMembers: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $match: { platformRole: { $ne: 'super_admin' } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          verified: { $sum: { $cond: [{ $ne: ['$emailVerifiedAt', null] }, 1, 0] } },
          staffTotal: { $sum: { $cond: [{ $eq: ['$accountType', 'staff'] }, 1, 0] } },
        },
      },
    ]),
    Company.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const connectedStaffCount = (await Membership.distinct('userId', { companyRole: 'staff', status: 'active' })).length;
  const u = userVerifyStats[0] || { total: 0, verified: 0, staffTotal: 0 };
  const m = membershipStats[0] || { avgMembershipsPerCompany: 0, companiesWithActiveMembers: 0 };

  const reqMap = Object.fromEntries(requestStats.map((r) => [r._id, r.count]));
  const totalReviewed = (reqMap.approved || 0) + (reqMap.rejected || 0);

  return {
    range,
    summary: {
      verificationRatePct: u.total > 0 ? Number(((u.verified / u.total) * 100).toFixed(1)) : 0,
      staffConnectionAdoptionPct: u.staffTotal > 0 ? Number(((connectedStaffCount / u.staffTotal) * 100).toFixed(1)) : 0,
      avgActiveMembershipsPerCompany: Number((m.avgMembershipsPerCompany || 0).toFixed(2)),
      requestApprovalRatePct: totalReviewed > 0 ? Number((((reqMap.approved || 0) / totalReviewed) * 100).toFixed(1)) : 0,
    },
    charts: {
      companyRegistrations: companyTrend.map((r) => ({ date: r._id, count: r.count })),
      userRegistrations: userTrend.map((r) => ({ date: r._id, companyAdmins: r.companyAdmins, staff: r.staff })),
      connectionRequests: [
        { status: 'Pending', count: reqMap.pending || 0 },
        { status: 'Approved', count: reqMap.approved || 0 },
        { status: 'Rejected', count: reqMap.rejected || 0 },
        { status: 'Cancelled', count: reqMap.cancelled || 0 },
        { status: 'Expired', count: reqMap.expired || 0 },
      ],
      companyStatuses: companyStatusStats.map((s) => ({ status: s._id, count: s.count })),
    },
  };
}

async function listSecurityEvents(queryParams = {}) {
  const { page, limit, skip } = parsePagination(queryParams, { defaultLimit: 15, maxLimit: 50 });
  const { search, action } = queryParams;

  const filter = { action: { $in: SECURITY_ACTIONS } };
  if (action && SECURITY_ACTIONS.includes(action)) {
    filter.action = action;
  }
  if (search && String(search).trim() !== '') {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ description: regex }, { action: regex }];
  }

  const [events, total] = await Promise.all([
    ActivityLog.find(filter)
      .select('user companyId action module description createdAt')
      .populate('user', 'fullName email accountType platformRole')
      .populate('companyId', 'companyName publicCompanyId')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  const severityFor = (act) => {
    if (['REFRESH_TOKEN_REUSE_DETECTED', 'ACCOUNT_LOCKED'].includes(act)) return 'critical';
    if (['UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT', 'PLATFORM_ACCESS_DENIED', 'MFA_VERIFICATION_FAILED'].includes(act)) return 'high';
    if (['USER_SUSPENDED', 'COMPANY_SUSPENDED', 'PERMISSION_DENIED', 'LOGIN_FAILED'].includes(act)) return 'medium';
    return 'info';
  };

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    items: events.map((e) => ({
      id: String(e._id),
      action: e.action,
      severity: severityFor(e.action),
      module: e.module,
      description: e.description,
      account: e.user ? { id: String(e.user._id), fullName: e.user.fullName, email: e.user.email } : null,
      company: e.companyId ? { id: String(e.companyId._id), companyName: e.companyId.companyName, publicCompanyId: e.companyId.publicCompanyId } : null,
      createdAt: e.createdAt,
    })),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
}

async function listSessions(queryParams = {}, currentSessionId = null) {
  const { page, limit, skip } = parsePagination(queryParams, { defaultLimit: 15, maxLimit: 50 });
  const { status = 'active', search } = queryParams;
  const now = new Date();

  const filter = {};
  if (status === 'active') {
    filter.revokedAt = null;
    filter.expiresAt = { $gt: now };
  } else if (status === 'revoked') {
    filter.revokedAt = { $ne: null };
  }

  if (search && String(search).trim() !== '') {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    const matchingUsers = await User.find({ $or: [{ fullName: regex }, { email: regex }] }).select('_id').limit(100).lean();
    filter.user = { $in: matchingUsers.map((u) => u._id) };
  }

  const [sessions, total] = await Promise.all([
    Session.find(filter)
      .select('user activeCompanyId platformRoleSnapshot authenticationLevel mfaVerified createdAt lastActivityAt expiresAt revokedAt revokedReason userAgent ipAddress')
      .populate('user', 'fullName email accountType platformRole')
      .populate('activeCompanyId', 'companyName publicCompanyId')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Session.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    items: sessions.map((s) => ({
      id: String(s._id),
      isCurrentSession: currentSessionId ? String(s._id) === String(currentSessionId) : false,
      status: s.revokedAt ? 'revoked' : s.expiresAt <= now ? 'expired' : 'active',
      user: s.user
        ? {
            id: String(s.user._id),
            fullName: s.user.fullName,
            email: s.user.email,
            accountType: s.user.platformRole === 'super_admin' ? 'super_admin' : s.user.accountType || 'legacy',
          }
        : null,
      company: s.activeCompanyId ? { companyName: s.activeCompanyId.companyName, publicCompanyId: s.activeCompanyId.publicCompanyId } : null,
      authenticationLevel: s.authenticationLevel,
      mfaVerified: Boolean(s.mfaVerified),
      createdAt: s.createdAt,
      lastActivityAt: s.lastActivityAt || s.createdAt,
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt || null,
      revokedReason: s.revokedReason || '',
      userAgent: s.userAgent || '',
      ipAddress: s.ipAddress || '',
    })),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
}

async function revokeSessionById({ sessionId, confirmCurrentSession = false, reason = '', actor, currentSessionId, ipAddress, userAgent }) {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    throw new AppError('Invalid session ID format.', 400);
  }
  const sessionDoc = await Session.findById(sessionId);
  if (!sessionDoc) {
    throw new AppError('Session not found.', 404);
  }
  if (sessionDoc.revokedAt) {
    throw new AppError('Session is already revoked.', 409);
  }
  const isCurrent = currentSessionId && String(sessionDoc._id) === String(currentSessionId);
  if (isCurrent && !confirmCurrentSession) {
    throw new AppError('Explicit confirmation is required to revoke your current active session.', 400, 'CURRENT_SESSION_CONFIRMATION_REQUIRED');
  }

  sessionDoc.revokedAt = new Date();
  sessionDoc.revokedReason = reason || 'platform_admin_revoked';
  await sessionDoc.save();

  await recordPlatformAudit({
    actor,
    action: 'SESSION_REVOKED',
    targetType: 'security',
    targetId: sessionDoc._id,
    ipAddress,
    userAgent,
    metadata: { targetUserId: String(sessionDoc.user), isCurrentSession: Boolean(isCurrent), reason },
  });

  return { revokedId: String(sessionDoc._id), isCurrentSession: Boolean(isCurrent) };
}

async function revokeSessionsBulk({ sessionIds, confirmCurrentSession = false, reason = '', actor, currentSessionId, ipAddress, userAgent }) {
  const includesCurrent = currentSessionId && sessionIds.some((id) => String(id) === String(currentSessionId));
  if (includesCurrent && !confirmCurrentSession) {
    throw new AppError('Selection includes your current session. Confirm explicitly or exclude it.', 400, 'CURRENT_SESSION_CONFIRMATION_REQUIRED');
  }

  const res = await Session.updateMany(
    { _id: { $in: sessionIds }, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason || 'platform_admin_bulk_revoked' } }
  );

  await recordPlatformAudit({
    actor,
    action: 'SESSIONS_BULK_REVOKED',
    targetType: 'security',
    ipAddress,
    userAgent,
    metadata: { requestedCount: sessionIds.length, revokedCount: res.modifiedCount || 0 },
  });

  return { revokedCount: res.modifiedCount || 0 };
}

async function listAuditLogs(queryParams = {}) {
  const { page, limit, skip } = parsePagination(queryParams, { defaultLimit: 15, maxLimit: 50 });
  const { search, action, targetType, status, startDate, endDate } = queryParams;

  const filter = {};
  if (action && action !== 'all') filter.action = action;
  if (targetType && targetType !== 'all') filter.targetType = targetType;
  if (status && ['success', 'failure', 'denied'].includes(status)) filter.status = status;
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) {
      const sd = new Date(startDate);
      if (!Number.isNaN(sd.getTime())) filter.createdAt.$gte = sd;
    }
    if (endDate) {
      const ed = new Date(endDate);
      if (!Number.isNaN(ed.getTime())) {
        ed.setUTCHours(23, 59, 59, 999);
        filter.createdAt.$lte = ed;
      }
    }
    if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
  }
  if (search && String(search).trim() !== '') {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ action: regex }, { targetId: regex }];
  }

  const [logs, total] = await Promise.all([
    PlatformAuditLog.find(filter)
      .populate('actorUserId', 'fullName email')
      .populate('companyId', 'companyName publicCompanyId')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PlatformAuditLog.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    items: logs.map((l) => ({
      id: String(l._id),
      action: l.action,
      actorRole: l.actorRole,
      actor: l.actorUserId ? { fullName: l.actorUserId.fullName, email: l.actorUserId.email } : null,
      targetType: l.targetType,
      targetId: l.targetId || null,
      company: l.companyId ? { companyName: l.companyId.companyName, publicCompanyId: l.companyId.publicCompanyId } : null,
      status: l.status,
      metadata: l.metadata || {},
      createdAt: l.createdAt,
    })),
    pagination: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
}

async function getPlatformSettings() {
  let settings = await PlatformSetting.findOne({ singletonKey: 'platform' }).lean();
  if (!settings) {
    settings = (await PlatformSetting.create({ singletonKey: 'platform' })).toObject();
  }
  return {
    platformName: settings.platformName,
    allowCompanyRegistration: settings.allowCompanyRegistration,
    allowStaffRegistration: settings.allowStaffRegistration,
    requireEmailVerification: settings.requireEmailVerification,
    requireSuperAdminMfa: settings.requireSuperAdminMfa,
    connectionRequestExpiryHours: settings.connectionRequestExpiryHours,
    maintenanceMode: settings.maintenanceMode,
    maintenanceMessage:
      settings.maintenanceMessage ||
      'InventIQ is undergoing scheduled maintenance. Business operations are temporarily paused.',
    updatedAt: settings.updatedAt,
  };
}

async function updatePlatformSettings({ payload, actor, ipAddress, userAgent }) {
  if (payload.requireSuperAdminMfa === false) {
    throw new AppError('Mandatory Super Admin MFA cannot be disabled.', 400, 'MFA_POLICY_IMMUTABLE');
  }
  if (payload.requireEmailVerification === false) {
    throw new AppError('Mandatory email verification cannot be disabled.', 400, 'EMAIL_VERIFICATION_POLICY_IMMUTABLE');
  }

  let settings = await PlatformSetting.findOne({ singletonKey: 'platform' });
  if (!settings) {
    settings = new PlatformSetting({ singletonKey: 'platform' });
  }

  const changedFields = [];
  for (const field of [
    'platformName',
    'allowCompanyRegistration',
    'allowStaffRegistration',
    'connectionRequestExpiryHours',
    'maintenanceMode',
    'maintenanceMessage',
  ]) {
    if (payload[field] !== undefined && payload[field] !== settings[field]) {
      settings[field] = payload[field];
      changedFields.push(field);
    }
  }
  settings.requireEmailVerification = true;
  settings.requireSuperAdminMfa = true;
  settings.updatedBy = actor._id;
  await settings.save();

  await recordPlatformAudit({
    actor,
    action: 'PLATFORM_SETTINGS_UPDATED',
    targetType: 'setting',
    targetId: settings._id,
    ipAddress,
    userAgent,
    metadata: { changedFields },
  });

  return getPlatformSettings();
}

async function updateSuperAdminProfile({ payload, actor, ipAddress, userAgent }) {
  const user = await User.findById(actor._id);
  if (!user || user.platformRole !== 'super_admin') {
    throw new AppError('Platform owner account not found.', 404);
  }
  if (payload.fullName !== undefined) user.fullName = payload.fullName;
  if (payload.phone !== undefined) user.phone = payload.phone;
  await user.save();

  await recordPlatformAudit({
    actor,
    action: 'PLATFORM_PROFILE_UPDATED',
    targetType: 'user',
    targetId: user._id,
    ipAddress,
    userAgent,
    metadata: { updatedFields: Object.keys(payload) },
  });

  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    phone: user.phone || '',
    platformRole: user.platformRole,
  };
}

async function publishPlatformAnnouncement({ title, message, priority = 'medium', actor, ipAddress, userAgent }) {
  const notification = await createPlatformNotification({
    title,
    message,
    category: 'platform_announcements',
    type: priority === 'critical' || priority === 'high' ? 'warning' : 'info',
    priority,
    module: 'platform',
    targetPath: '/platform/notifications',
    dedupKey: `platform-announcement:${Date.now()}:${title.slice(0, 24)}`,
    createdBy: actor._id,
  });

  await recordPlatformAudit({
    actor,
    action: 'PLATFORM_ANNOUNCEMENT_PUBLISHED',
    targetType: 'platform',
    targetId: notification?._id || actor._id,
    ipAddress,
    userAgent,
    metadata: { title, priority },
  });

  return notification;
}

module.exports = {
  getPlatformDashboard,
  listCompanies,
  getCompanyDetails,
  suspendCompany,
  reactivateCompany,
  listUsers,
  getUserDetails,
  suspendUserAccount,
  reactivateUserAccount,
  revokeUserSessions,
  listMemberships,
  getPlatformAnalytics,
  getSystemHealthSummary,
  listSecurityEvents,
  listSessions,
  revokeSessionById,
  revokeSessionsBulk,
  listAuditLogs,
  getPlatformSettings,
  updatePlatformSettings,
  publishPlatformAnnouncement,
  updateSuperAdminProfile,
};
