const mongoose = require('mongoose');
const crypto = require('crypto');
const Company = require('../models/Company');
const User = require('../models/User');
const Membership = require('../models/Membership');
const MembershipHistory = require('../models/MembershipHistory');
const CompanyInvite = require('../models/CompanyInvite');
const ConnectionRequest = require('../models/ConnectionRequest');
const Counter = require('../models/Counter');
const Notification = require('../models/Notification');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const { runInTransaction } = require('../utils/transaction');
const { DEFAULT_STAFF_PERMISSIONS } = require('../utils/permissions');
const { logSecurityEvent } = require('../utils/securityLogger');

const { normalizeConnectionCode, hashConnectionCode } = CompanyInvite;

const PENDING_REQUEST_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

class ConnectionRequestError extends Error {
  constructor(message, statusCode = 400, code = 'CONNECTION_REQUEST_ERROR') {
    super(message);
    this.name = 'ConnectionRequestError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function createDeduplicatedNotification(doc, session = null) {
  try {
    if (session) {
      await Notification.create([doc], { session });
    } else {
      await Notification.create(doc);
    }
  } catch (err) {
    if (err && err.code === 11000) {
      return;
    }
    throw err;
  }
}

async function expireStalePendingRequests(filter = {}, session = null) {
  const now = new Date();
  const queryFilter = {
    ...filter,
    status: 'pending',
    expiresAt: { $lte: now },
  };
  const findQ = ConnectionRequest.find(queryFilter).select('_id companyId requesterUserId');
  if (session) findQ.session(session);
  const stale = await findQ.lean();

  if (!stale.length) return 0;

  const updQ = ConnectionRequest.updateMany(
    { _id: { $in: stale.map((s) => s._id) }, status: 'pending' },
    { $set: { status: 'expired', processedAt: now } }
  );
  if (session) updQ.session(session);
  const res = await updQ;

  for (const reqDoc of stale) {
    await createDeduplicatedNotification(
      {
        scope: 'account',
        recipientUserId: reqDoc.requesterUserId,
        companyId: null,
        title: 'Connection Request Expired',
        message: 'Your pending company connection request has expired. Request a fresh Connection ID to apply again.',
        type: 'warning',
        priority: 'medium',
        module: 'connection',
        dedupKey: `conn-req-expired:${reqDoc._id}`,
      },
      session
    );
  }
  return res.modifiedCount || 0;
}

async function allocateNextEmployeeId(companyId, session) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const seq = await Counter.nextSequence(companyId, 'employee', session);
    const candidate = `EMP-${String(seq).padStart(4, '0')}`;
    const exists = await Membership.findOne({ companyId, employeeId: candidate })
      .select('_id')
      .session(session)
      .lean();
    if (!exists) {
      return candidate;
    }
  }
  throw new ConnectionRequestError(
    'Unable to allocate a unique Employee ID. Please retry.',
    500,
    'EMPLOYEE_ID_ALLOCATION_FAILED'
  );
}

function formatStaffRequest(doc) {
  if (!doc) return null;
  const company = doc.companyId && typeof doc.companyId === 'object' ? doc.companyId : null;
  const membership =
    doc.approvedMembershipId && typeof doc.approvedMembershipId === 'object'
      ? doc.approvedMembershipId
      : null;

  const location = company
    ? [company.address?.city, company.address?.state, company.address?.country]
        .filter(Boolean)
        .join(', ')
    : '';

  const resolvedCompanyName =
    company?.companyName || doc.companyNameSnapshot || 'Company';
  const resolvedPublicId =
    company?.publicCompanyId || doc.publicCompanyIdSnapshot || '';

  return {
    id: String(doc._id),
    status: doc.status,
    message: doc.message || '',
    rejectionReason: doc.rejectionReason || '',
    requestedAt: doc.requestedAt || doc.createdAt,
    expiresAt: doc.expiresAt,
    processedAt: doc.processedAt || null,
    cancelledAt: doc.cancelledAt || null,
    decisionAt: doc.processedAt || doc.cancelledAt || null,
    companyName: resolvedCompanyName,
    publicCompanyId: resolvedPublicId,
    company:
      company || doc.companyNameSnapshot
        ? {
            companyName: resolvedCompanyName,
            publicCompanyId: resolvedPublicId,
            businessCategory: company?.businessCategory || 'General retail',
            location: location || 'Verified Business',
          }
        : null,
    membership: membership
      ? {
          employeeId: membership.employeeId,
          companyRole: membership.companyRole,
          status: membership.status,
        }
      : null,
  };
}

function formatAdminRequest(doc) {
  if (!doc) return null;
  const requester =
    doc.requesterUserId && typeof doc.requesterUserId === 'object' ? doc.requesterUserId : null;
  const reviewer =
    doc.processedBy && typeof doc.processedBy === 'object' ? doc.processedBy : null;

  return {
    id: String(doc._id),
    status: doc.status,
    message: doc.message || '',
    rejectionReason: doc.rejectionReason || '',
    inviteVersion: doc.inviteVersion || 1,
    requestedAt: doc.requestedAt || doc.createdAt,
    expiresAt: doc.expiresAt,
    processedAt: doc.processedAt || null,
    cancelledAt: doc.cancelledAt || null,
    reviewedBy: reviewer ? { fullName: reviewer.fullName, email: reviewer.email } : null,
    staff: requester
      ? {
          id: String(requester._id),
          fullName: requester.fullName,
          email: requester.email,
          phone:
            requester.phone && requester.phone !== '+00 00000 00000' ? requester.phone : '',
          emailVerified: Boolean(requester.emailVerifiedAt),
        }
      : null,
  };
}

async function submitConnectionRequest({ rawCode, message = '', actorUser, idempotencyKey = '', req }) {
  if (
    !actorUser ||
    actorUser.platformRole !== 'user' ||
    actorUser.accountType !== 'staff' ||
    !actorUser.isActive ||
    actorUser.accountStatus !== 'active' ||
    !actorUser.emailVerifiedAt
  ) {
    throw new ConnectionRequestError(
      'Only active, email-verified Staff accounts can submit a connection request.',
      403,
      'STAFF_ELIGIBILITY_REQUIRED'
    );
  }

  const normalized = normalizeConnectionCode(rawCode);
  if (!/^IQ[A-Z2-9]{16}$/.test(normalized)) {
    throw new ConnectionRequestError(
      'Invalid or expired Company Connection ID.',
      404,
      'INVALID_CONNECTION_ID'
    );
  }

  const requestHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ normalized, message: message.trim() }))
    .digest('hex');

  if (idempotencyKey) {
    const existingIdem = await IdempotencyRecord.findOne({
      scopeKey: 'global',
      user: actorUser._id,
      scope: 'connection_request',
      key: idempotencyKey,
    }).lean();
    if (existingIdem) {
      if (existingIdem.requestHash !== requestHash) {
        throw new ConnectionRequestError(
          'Idempotency-Key already used with a different request payload.',
          409,
          'IDEMPOTENCY_CONFLICT'
        );
      }
      if (existingIdem.status === 'completed' && existingIdem.responseBody) {
        return existingIdem.responseBody;
      }
    }
  }

  const now = new Date();
  const codeDigest = hashConnectionCode(normalized);
  const invite = await CompanyInvite.findOne({ codeDigest }).lean();
  if (!invite || invite.status !== 'active' || (invite.expiresAt && new Date(invite.expiresAt) <= now)) {
    throw new ConnectionRequestError(
      'Invalid or expired Company Connection ID.',
      404,
      'INVALID_CONNECTION_ID'
    );
  }

  const company = await Company.findById(invite.companyId)
    .select('publicCompanyId companyName businessCategory address.city address.state address.country status')
    .lean();
  if (!company || company.status !== 'active') {
    throw new ConnectionRequestError(
      'Invalid or expired Company Connection ID.',
      404,
      'INVALID_CONNECTION_ID'
    );
  }

  const createdPayload = await runInTransaction(async (session) => {
    await expireStalePendingRequests({ requesterUserId: actorUser._id }, session);

    const activeMembership = await Membership.findOne({
      userId: actorUser._id,
      status: 'active',
    })
      .select('_id')
      .session(session)
      .lean();
    if (activeMembership) {
      throw new ConnectionRequestError(
        'You already belong to an active company workspace.',
        409,
        'ACTIVE_MEMBERSHIP_EXISTS'
      );
    }

    // Revalidate invite inside transaction
    const liveInvite = await CompanyInvite.findOne({
      _id: invite._id,
      status: 'active',
    })
      .session(session)
      .lean();
    if (!liveInvite || (liveInvite.expiresAt && new Date(liveInvite.expiresAt) <= now)) {
      throw new ConnectionRequestError(
        'Invalid or expired Company Connection ID.',
        404,
        'INVALID_CONNECTION_ID'
      );
    }

    const existingPending = await ConnectionRequest.findOne({
      requesterUserId: actorUser._id,
      status: 'pending',
    })
      .session(session)
      .lean();

    if (existingPending) {
      if (String(existingPending.companyId) === String(company._id)) {
        throw new ConnectionRequestError(
          'You already have a pending connection request for this company.',
          409,
          'PENDING_REQUEST_EXISTS'
        );
      }
      throw new ConnectionRequestError(
        'You already have an active pending connection request. Cancel it before applying to another company.',
        409,
        'ACTIVE_PENDING_REQUEST_EXISTS'
      );
    }

    let createdDoc;
    try {
      const [doc] = await ConnectionRequest.create(
        [
          {
            companyId: company._id,
            companyNameSnapshot: company.companyName || '',
            publicCompanyIdSnapshot: company.publicCompanyId || '',
            requesterUserId: actorUser._id,
            companyInviteId: liveInvite._id,
            inviteVersion: liveInvite.version || 1,
            status: 'pending',
            message: message.trim(),
            requestedAt: now,
            expiresAt: new Date(now.getTime() + PENDING_REQUEST_TTL_MS),
          },
        ],
        { session }
      );
      createdDoc = doc;
    } catch (err) {
      if (err && err.code === 11000) {
        throw new ConnectionRequestError(
          'A pending connection request already exists for your account.',
          409,
          'ACTIVE_PENDING_REQUEST_EXISTS'
        );
      }
      throw err;
    }

    await logSecurityEvent({
      actor: actorUser,
      companyId: company._id,
      action: 'CONNECTION_REQUEST_CREATED',
      moduleName: 'connection',
      description: `Staff ${actorUser.email} submitted a connection request`,
      targetId: createdDoc._id,
      metadata: { inviteVersion: liveInvite.version || 1, ip: req?.ip || null },
      session,
    });

    await createDeduplicatedNotification(
      {
        scope: 'company',
        companyId: company._id,
        title: 'New Staff Connection Request',
        message: `${actorUser.fullName} requested to join your company workspace.`,
        type: 'info',
        priority: 'medium',
        module: 'connection',
        createdBy: actorUser._id,
        dedupKey: `conn-req-new-company:${createdDoc._id}`,
      },
      session
    );

    await createDeduplicatedNotification(
      {
        scope: 'account',
        recipientUserId: actorUser._id,
        companyId: null,
        title: 'Connection Request Submitted',
        message: `Your request to join ${company.companyName} is pending administrator review.`,
        type: 'info',
        priority: 'low',
        module: 'connection',
        dedupKey: `conn-req-new-staff:${createdDoc._id}`,
      },
      session
    );

    const populated = await ConnectionRequest.findById(createdDoc._id)
      .populate('companyId', 'publicCompanyId companyName businessCategory address.city address.state address.country')
      .session(session)
      .lean();

    const responseData = { request: formatStaffRequest(populated) };

    if (idempotencyKey) {
      await IdempotencyRecord.create(
        [
          {
            scopeKey: 'global',
            user: actorUser._id,
            scope: 'connection_request',
            key: idempotencyKey,
            requestHash,
            status: 'completed',
            statusCode: 201,
            responseBody: responseData,
          },
        ],
        { session }
      );
    }

    return responseData;
  });

  return createdPayload;
}

async function listStaffConnectionRequests({ actorUser }) {
  await expireStalePendingRequests({ requesterUserId: actorUser._id });
  const docs = await ConnectionRequest.find({ requesterUserId: actorUser._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .populate('companyId', 'publicCompanyId companyName businessCategory address.city address.state address.country')
    .populate('approvedMembershipId', 'employeeId companyRole status')
    .lean();

  const requests = docs.map(formatStaffRequest);
  const currentRequest =
    requests.find((r) => r.status === 'pending') || requests[0] || null;

  return { currentRequest, requests };
}

async function getStaffConnectionRequest({ requestId, actorUser }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }
  await expireStalePendingRequests({ requesterUserId: actorUser._id });
  const doc = await ConnectionRequest.findOne({
    _id: requestId,
    requesterUserId: actorUser._id,
  })
    .populate('companyId', 'publicCompanyId companyName businessCategory address.city address.state address.country')
    .populate('approvedMembershipId', 'employeeId companyRole status')
    .lean();

  if (!doc) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }

  return { request: formatStaffRequest(doc) };
}

async function cancelStaffConnectionRequest({ requestId, actorUser }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }

  const now = new Date();
  return await runInTransaction(async (session) => {
    await expireStalePendingRequests({ requesterUserId: actorUser._id }, session);

    const updated = await ConnectionRequest.findOneAndUpdate(
      { _id: requestId, requesterUserId: actorUser._id, status: 'pending' },
      {
        $set: {
          status: 'cancelled',
          cancelledAt: now,
          cancelledBy: actorUser._id,
          processedAt: now,
        },
      },
      { returnDocument: 'after', session }
    );

    if (!updated) {
      const existing = await ConnectionRequest.findOne({
        _id: requestId,
        requesterUserId: actorUser._id,
      })
        .select('status')
        .session(session)
        .lean();
      if (!existing) {
        throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
      }
      throw new ConnectionRequestError(
        `Only pending requests can be cancelled (current status: ${existing.status}).`,
        409,
        'REQUEST_NOT_PENDING'
      );
    }

    await logSecurityEvent({
      actor: actorUser,
      companyId: updated.companyId,
      action: 'CONNECTION_REQUEST_CANCELLED',
      moduleName: 'connection',
      description: `Staff ${actorUser.email} cancelled connection request`,
      targetId: updated._id,
      session,
    });

    await createDeduplicatedNotification(
      {
        scope: 'company',
        companyId: updated.companyId,
        title: 'Staff Cancelled Connection Request',
        message: `${actorUser.fullName} cancelled their pending connection request.`,
        type: 'info',
        priority: 'low',
        module: 'connection',
        createdBy: actorUser._id,
        dedupKey: `conn-req-cancelled:${updated._id}`,
      },
      session
    );

    const populated = await ConnectionRequest.findById(updated._id)
      .populate('companyId', 'publicCompanyId companyName businessCategory address.city address.state address.country')
      .session(session)
      .lean();

    return { request: formatStaffRequest(populated) };
  });
}

async function listCompanyConnectionRequests({ companyId, status = 'pending', search = '', page = 1, limit = 10 }) {
  await expireStalePendingRequests({ companyId });

  const filter = { companyId };
  if (status && status !== 'all') {
    filter.status = status;
  }

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    const matchedUsers = await User.find({
      $or: [{ fullName: regex }, { email: regex }],
    })
      .select('_id')
      .limit(100)
      .lean();
    filter.requesterUserId = { $in: matchedUsers.map((u) => u._id) };
  }

  const skip = (page - 1) * limit;
  const [docs, total, pendingCount] = await Promise.all([
    ConnectionRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('requesterUserId', 'fullName email phone emailVerifiedAt')
      .populate('processedBy', 'fullName email')
      .lean(),
    ConnectionRequest.countDocuments(filter),
    ConnectionRequest.countDocuments({ companyId, status: 'pending' }),
  ]);

  return {
    requests: docs.map(formatAdminRequest),
    pendingCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getCompanyConnectionRequest({ companyId, requestId }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }
  await expireStalePendingRequests({ companyId });
  const doc = await ConnectionRequest.findOne({ _id: requestId, companyId })
    .populate('requesterUserId', 'fullName email phone emailVerifiedAt')
    .populate('processedBy', 'fullName email')
    .lean();

  if (!doc) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }
  return { request: formatAdminRequest(doc) };
}

async function approveCompanyConnectionRequest({ companyId, requestId, adminUser }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }

  const now = new Date();
  return await runInTransaction(async (session) => {
    // 1. Revalidate admin authority inside transaction
    const adminMembership = await Membership.findOne({
      companyId,
      userId: adminUser._id,
      status: 'active',
      companyRole: 'company_admin',
    })
      .select('_id')
      .session(session)
      .lean();
    if (!adminMembership) {
      throw new ConnectionRequestError(
        'Company Administrator authority required.',
        403,
        'COMPANY_ADMIN_REQUIRED'
      );
    }

    // 2. Write-fence on Company document forces serialization against concurrent suspension
    const company = await Company.findOneAndUpdate(
      { _id: companyId, status: 'active' },
      { $set: { lastActivityAt: now } },
      { session, returnDocument: 'after' }
    )
      .select('companyName status')
      .lean();
    if (!company) {
      throw new ConnectionRequestError('Company workspace is suspended or inactive.', 403, 'COMPANY_SUSPENDED');
    }

    // 3. Atomically transition pending request (prevents approval vs rejection/cancellation/duplicate approval races)
    const approvedReq = await ConnectionRequest.findOneAndUpdate(
      { _id: requestId, companyId, status: 'pending', expiresAt: { $gt: now } },
      {
        $set: {
          status: 'approved',
          processedBy: adminUser._id,
          processedAt: now,
        },
      },
      { returnDocument: 'after', session }
    );

    if (!approvedReq) {
      const existing = await ConnectionRequest.findOne({ _id: requestId, companyId })
        .select('status expiresAt')
        .session(session)
        .lean();
      if (!existing) {
        throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
      }
      if (existing.status === 'pending' && existing.expiresAt <= now) {
        throw new ConnectionRequestError(
          'Connection request has expired and cannot be approved.',
          409,
          'REQUEST_EXPIRED'
        );
      }
      throw new ConnectionRequestError(
        `Connection request is already ${existing.status}.`,
        409,
        'REQUEST_NOT_PENDING'
      );
    }

    // 4. Revalidate invite status & version (prevents approval vs rotate/revoke races)
    const activeInvite = await CompanyInvite.findOne({
      _id: approvedReq.companyInviteId,
      companyId,
      status: 'active',
      version: approvedReq.inviteVersion || 1,
    })
      .session(session)
      .lean();

    if (!activeInvite || (activeInvite.expiresAt && new Date(activeInvite.expiresAt) <= now)) {
      throw new ConnectionRequestError(
        'Associated Company Connection ID has been rotated, revoked, or expired.',
        409,
        'INVITE_NO_LONGER_ACTIVE'
      );
    }

    // 5. Revalidate requesting Staff user
    const staffUser = await User.findOne({
      _id: approvedReq.requesterUserId,
      isActive: true,
      accountStatus: 'active',
      emailVerifiedAt: { $ne: null },
      accountType: 'staff',
      platformRole: 'user',
    })
      .select('fullName email')
      .session(session)
      .lean();

    if (!staffUser) {
      throw new ConnectionRequestError(
        'Requesting Staff account is inactive or unverified.',
        409,
        'STAFF_ACCOUNT_INELIGIBLE'
      );
    }

    // 6. Confirm no conflicting active membership
    const conflictingActive = await Membership.findOne({
      userId: staffUser._id,
      status: 'active',
    })
      .select('_id companyId')
      .session(session)
      .lean();

    if (conflictingActive) {
      throw new ConnectionRequestError(
        'Staff user already belongs to an active company workspace.',
        409,
        'ACTIVE_MEMBERSHIP_EXISTS'
      );
    }

    // 7. Create or safely reactivate historical membership for this company-user pair
    const existingPairMembership = await Membership.findOne({
      companyId,
      userId: staffUser._id,
    })
      .session(session)
      .lean();

    const employeeId = existingPairMembership?.employeeId
      ? existingPairMembership.employeeId
      : await allocateNextEmployeeId(companyId, session);

    let membershipDoc;
    if (existingPairMembership) {
      membershipDoc = await Membership.findOneAndUpdate(
        { _id: existingPairMembership._id, status: { $ne: 'active' } },
        {
          $set: {
            companyRole: 'staff',
            employeeId,
            permissions: [...DEFAULT_STAFF_PERMISSIONS],
            status: 'active',
            joinedAt: now,
            approvedBy: adminUser._id,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: '',
            revokedAt: null,
            removedAt: null,
            removedBy: null,
            removalReason: '',
            removalType: '',
            statusReason: '',
            updatedBy: adminUser._id,
          },
        },
        { returnDocument: 'after', session }
      );
    } else {
      const [createdMem] = await Membership.create(
        [
          {
            companyId,
            userId: staffUser._id,
            companyRole: 'staff',
            employeeId,
            permissions: [...DEFAULT_STAFF_PERMISSIONS],
            status: 'active',
            joinedAt: now,
            approvedBy: adminUser._id,
          },
        ],
        { session }
      );
      membershipDoc = createdMem;
    }

    // 8. Record MembershipHistory (initial approval vs controlled rejoin)
    await MembershipHistory.create(
      [
        {
          companyId,
          membershipId: membershipDoc._id,
          targetUserId: staffUser._id,
          actorUserId: adminUser._id,
          actorNameSnapshot: adminUser.fullName || '',
          actorEmailSnapshot: adminUser.email || '',
          eventType: existingPairMembership ? 'membership_rejoined' : 'membership_approved',
          previousStatus: existingPairMembership ? existingPairMembership.status : '',
          newStatus: 'active',
          previousPermissions: existingPairMembership ? existingPairMembership.permissions || [] : [],
          newPermissions: membershipDoc.permissions,
          previousDesignation: existingPairMembership?.designation || '',
          newDesignation: membershipDoc.designation || '',
          reason: existingPairMembership ? 'Rejoined via approved connection request' : 'Approved connection request',
          metadata: { employeeId: membershipDoc.employeeId, requestId: String(approvedReq._id) },
        },
      ],
      { session }
    );

    // 9. Link created membership to request
    await ConnectionRequest.updateOne(
      { _id: approvedReq._id },
      { $set: { approvedMembershipId: membershipDoc._id } },
      { session }
    );

    // 10. Audit events
    await logSecurityEvent({
      actor: adminUser,
      companyId,
      action: 'CONNECTION_REQUEST_APPROVED',
      moduleName: 'connection',
      description: `Approved Staff connection request for ${staffUser.email}`,
      targetId: approvedReq._id,
      metadata: { membershipId: String(membershipDoc._id), employeeId: membershipDoc.employeeId },
      session,
    });

    await logSecurityEvent({
      actor: adminUser,
      companyId,
      action: 'STAFF_MEMBERSHIP_CREATED',
      moduleName: 'staff',
      description: `Created active Staff membership for ${staffUser.email}`,
      targetId: membershipDoc._id,
      metadata: { employeeId: membershipDoc.employeeId, permissions: membershipDoc.permissions },
      session,
    });

    await logSecurityEvent({
      actor: adminUser,
      companyId,
      action: 'EMPLOYEE_ID_ASSIGNED',
      moduleName: 'staff',
      description: `Assigned ${membershipDoc.employeeId} to ${staffUser.email}`,
      targetId: membershipDoc._id,
      metadata: { employeeId: membershipDoc.employeeId },
      session,
    });

    // 11. Deduplicated Staff approval notification
    await createDeduplicatedNotification(
      {
        scope: 'account',
        recipientUserId: staffUser._id,
        companyId: null,
        title: 'Connection Request Approved',
        message: `Your request to join ${company.companyName} was approved. Assigned Employee ID: ${membershipDoc.employeeId}.`,
        type: 'success',
        priority: 'high',
        module: 'connection',
        createdBy: adminUser._id,
        dedupKey: `conn-req-approved:${approvedReq._id}`,
      },
      session
    );

    const populated = await ConnectionRequest.findById(approvedReq._id)
      .populate('requesterUserId', 'fullName email phone emailVerifiedAt')
      .populate('processedBy', 'fullName email')
      .session(session)
      .lean();

    return {
      request: formatAdminRequest(populated),
      membership: {
        id: String(membershipDoc._id),
        employeeId: membershipDoc.employeeId,
        companyRole: membershipDoc.companyRole,
        permissions: membershipDoc.permissions,
        status: membershipDoc.status,
      },
    };
  });
}

async function rejectCompanyConnectionRequest({ companyId, requestId, adminUser, reason = '' }) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
  }

  const now = new Date();
  return await runInTransaction(async (session) => {
    const company = await Company.findOne({ _id: companyId, status: 'active' })
      .select('companyName status')
      .session(session)
      .lean();
    if (!company) {
      throw new ConnectionRequestError('Company workspace is suspended or inactive.', 403, 'COMPANY_SUSPENDED');
    }

    const rejected = await ConnectionRequest.findOneAndUpdate(
      { _id: requestId, companyId, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          processedBy: adminUser._id,
          processedAt: now,
          rejectionReason: reason.trim(),
        },
      },
      { returnDocument: 'after', session }
    );

    if (!rejected) {
      const existing = await ConnectionRequest.findOne({ _id: requestId, companyId })
        .select('status')
        .session(session)
        .lean();
      if (!existing) {
        throw new ConnectionRequestError('Connection request not found.', 404, 'REQUEST_NOT_FOUND');
      }
      throw new ConnectionRequestError(
        `Connection request is already ${existing.status}.`,
        409,
        'REQUEST_NOT_PENDING'
      );
    }

    await logSecurityEvent({
      actor: adminUser,
      companyId,
      action: 'CONNECTION_REQUEST_REJECTED',
      moduleName: 'connection',
      description: `Rejected Staff connection request`,
      targetId: rejected._id,
      metadata: { hasReason: Boolean(reason.trim()) },
      session,
    });

    await createDeduplicatedNotification(
      {
        scope: 'account',
        recipientUserId: rejected.requesterUserId,
        companyId: null,
        title: 'Connection Request Rejected',
        message: reason.trim()
          ? `Your request to join ${company.companyName} was declined: ${reason.trim()}`
          : `Your request to join ${company.companyName} was declined.`,
        type: 'warning',
        priority: 'medium',
        module: 'connection',
        createdBy: adminUser._id,
        dedupKey: `conn-req-rejected:${rejected._id}`,
      },
      session
    );

    const populated = await ConnectionRequest.findById(rejected._id)
      .populate('requesterUserId', 'fullName email phone emailVerifiedAt')
      .populate('processedBy', 'fullName email')
      .session(session)
      .lean();

    return { request: formatAdminRequest(populated) };
  });
}

module.exports = {
  ConnectionRequestError,
  PENDING_REQUEST_TTL_MS,
  submitConnectionRequest,
  listStaffConnectionRequests,
  getStaffConnectionRequest,
  cancelStaffConnectionRequest,
  listCompanyConnectionRequests,
  getCompanyConnectionRequest,
  approveCompanyConnectionRequest,
  rejectCompanyConnectionRequest,
};
