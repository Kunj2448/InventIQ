const Company = require('../models/Company');
const CompanyInvite = require('../models/CompanyInvite');
const ConnectionRequest = require('../models/ConnectionRequest');
const { runInTransaction } = require('../utils/transaction');
const { assertActiveCompanyWriteFence } = require('../utils/tenantAuthorization');
const { logSecurityEvent } = require('../utils/securityLogger');

const {
  normalizeConnectionCode,
  generateConnectionCode,
  hashConnectionCode,
  buildCodeHint,
} = CompanyInvite;

class ConnectionInviteError extends Error {
  constructor(message, statusCode = 400, code = 'CONNECTION_INVITE_ERROR') {
    super(message);
    this.name = 'ConnectionInviteError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function formatInviteSummary(invite) {
  if (!invite) return null;
  const now = new Date();
  const isExpired = Boolean(invite.expiresAt && new Date(invite.expiresAt) <= now);
  return {
    id: String(invite._id),
    codeHint: invite.codeHint,
    status: isExpired && invite.status === 'active' ? 'expired' : invite.status,
    version: invite.version,
    expiresAt: invite.expiresAt || null,
    createdAt: invite.createdAt || null,
    rotatedAt: invite.rotatedAt || null,
    revokedAt: invite.revokedAt || null,
  };
}

async function createUniqueInviteDoc({ companyId, actorUser, version, expiresInDays = null, session = null }) {
  const expiresAt = expiresInDays
    ? new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000)
    : null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const rawCode = generateConnectionCode();
    const codeDigest = hashConnectionCode(rawCode);
    const codeHint = buildCodeHint(rawCode);

    try {
      const [created] = await CompanyInvite.create(
        [
          {
            companyId,
            codeDigest,
            codeHint,
            status: 'active',
            version,
            createdBy: actorUser._id,
            expiresAt,
          },
        ],
        session ? { session } : undefined
      );
      return { inviteDoc: created, rawCode };
    } catch (err) {
      if (err && err.code === 11000 && err.keyPattern?.codeDigest) {
        continue;
      }
      throw err;
    }
  }

  throw new ConnectionInviteError(
    'Unable to generate a unique Company Connection ID. Please try again.',
    500,
    'CONNECTION_ID_COLLISION'
  );
}

async function getCompanyConnectionIdSummary({ companyId }) {
  const activeInvite = await CompanyInvite.findOne({ companyId, status: 'active' }).lean();
  const latestInvite =
    activeInvite ||
    (await CompanyInvite.findOne({ companyId }).sort({ version: -1, createdAt: -1 }).lean());

  const now = new Date();
  const hasActiveCode = Boolean(
    activeInvite && (!activeInvite.expiresAt || new Date(activeInvite.expiresAt) > now)
  );

  return {
    hasActiveCode,
    activeInvite: hasActiveCode ? formatInviteSummary(activeInvite) : null,
    latestInvite: latestInvite ? formatInviteSummary(latestInvite) : null,
  };
}

async function generateCompanyConnectionId({ companyId, actorUser, expiresInDays = null }) {
  const company = await Company.findById(companyId).select('status').lean();
  if (!company || company.status !== 'active') {
    throw new ConnectionInviteError('Only active companies can generate a Connection ID.', 403, 'COMPANY_INACTIVE');
  }

  const existingActive = await CompanyInvite.findOne({ companyId, status: 'active' }).lean();
  const now = new Date();
  if (existingActive && (!existingActive.expiresAt || new Date(existingActive.expiresAt) > now)) {
    throw new ConnectionInviteError(
      'An active Company Connection ID already exists. Rotate it to issue a replacement.',
      409,
      'ACTIVE_CONNECTION_ID_EXISTS'
    );
  }

  const result = await runInTransaction(async (session) => {
    await assertActiveCompanyWriteFence(companyId, session);
    if (existingActive) {
      await CompanyInvite.updateOne(
        { _id: existingActive._id, status: 'active' },
        { $set: { status: 'expired' } },
        { session }
      );
    }

    const prev = await CompanyInvite.findOne({ companyId })
      .sort({ version: -1 })
      .select('version')
      .session(session)
      .lean();
    const nextVersion = (prev?.version || 0) + 1;

    const { inviteDoc, rawCode } = await createUniqueInviteDoc({
      companyId,
      actorUser,
      version: nextVersion,
      expiresInDays,
      session,
    });

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'COMPANY_CONNECTION_ID_GENERATED',
      moduleName: 'company',
      description: 'Generated new Company Connection ID',
      targetId: inviteDoc._id,
      metadata: { version: nextVersion, expiresAt: inviteDoc.expiresAt || null },
      session,
    });

    return { invite: formatInviteSummary(inviteDoc), connectionCode: rawCode };
  });

  return result;
}

async function rotateCompanyConnectionId({ companyId, actorUser, expiresInDays = null }) {
  const company = await Company.findById(companyId).select('status').lean();
  if (!company || company.status !== 'active') {
    throw new ConnectionInviteError('Only active companies can rotate a Connection ID.', 403, 'COMPANY_INACTIVE');
  }

  const now = new Date();

  const result = await runInTransaction(async (session) => {
    const prevActive = await CompanyInvite.findOneAndUpdate(
      { companyId, status: 'active' },
      { $set: { status: 'rotated', rotatedAt: now } },
      { returnDocument: 'before', session }
    );

    let expiredPendingRequestsCount = 0;
    await assertActiveCompanyWriteFence(companyId, session);
    if (prevActive) {
      const expiredRes = await ConnectionRequest.updateMany(
        { companyId, companyInviteId: prevActive._id, status: 'pending' },
        { $set: { status: 'expired', processedAt: now } },
        { session }
      );
      expiredPendingRequestsCount = expiredRes.modifiedCount || 0;
    }

    const latest = await CompanyInvite.findOne({ companyId })
      .sort({ version: -1 })
      .select('version')
      .session(session)
      .lean();
    const nextVersion = (latest?.version || 0) + 1;

    const { inviteDoc, rawCode } = await createUniqueInviteDoc({
      companyId,
      actorUser,
      version: nextVersion,
      expiresInDays,
      session,
    });

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'COMPANY_CONNECTION_ID_ROTATED',
      moduleName: 'company',
      description: 'Rotated Company Connection ID and expired pending requests for previous code',
      targetId: inviteDoc._id,
      metadata: {
        version: nextVersion,
        previousVersion: prevActive?.version || null,
        expiredPendingRequestsCount,
      },
      session,
    });

    return {
      invite: formatInviteSummary(inviteDoc),
      connectionCode: rawCode,
      expiredPendingRequestsCount,
    };
  });

  return result;
}

async function revokeCompanyConnectionId({ companyId, actorUser }) {
  const now = new Date();

  return await runInTransaction(async (session) => {
    const revoked = await CompanyInvite.findOneAndUpdate(
      { companyId, status: 'active' },
      { $set: { status: 'revoked', revokedAt: now } },
      { returnDocument: 'after', session }
    );

    if (!revoked) {
      throw new ConnectionInviteError(
        'No active Company Connection ID found to revoke.',
        404,
        'NO_ACTIVE_CONNECTION_ID'
      );
    }

    const expiredRes = await ConnectionRequest.updateMany(
      { companyId, companyInviteId: revoked._id, status: 'pending' },
      { $set: { status: 'expired', processedAt: now } },
      { session }
    );

    await logSecurityEvent({
      actor: actorUser,
      companyId,
      action: 'COMPANY_CONNECTION_ID_REVOKED',
      moduleName: 'company',
      description: 'Revoked active Company Connection ID',
      targetId: revoked._id,
      metadata: {
        version: revoked.version,
        expiredPendingRequestsCount: expiredRes.modifiedCount || 0,
      },
      session,
    });

    return {
      revokedInvite: formatInviteSummary(revoked),
      expiredPendingRequestsCount: expiredRes.modifiedCount || 0,
    };
  });
}

async function lookupCompanyByConnectionCode({ rawCode, actorUser, req }) {
  const normalized = normalizeConnectionCode(rawCode);
  if (!/^IQ[A-Z2-9]{16}$/.test(normalized)) {
    await logSecurityEvent({
      actor: actorUser,
      action: 'CONNECTION_ID_LOOKUP_FAILED',
      moduleName: 'connection',
      description: 'Connection ID lookup rejected (invalid format)',
      metadata: { ip: req?.ip || null },
    });
    throw new ConnectionInviteError(
      'Invalid or expired Company Connection ID.',
      404,
      'INVALID_CONNECTION_ID'
    );
  }

  const codeDigest = hashConnectionCode(normalized);
  const invite = await CompanyInvite.findOne({ codeDigest }).lean();
  const now = new Date();

  if (!invite || invite.status !== 'active' || (invite.expiresAt && new Date(invite.expiresAt) <= now)) {
    await logSecurityEvent({
      actor: actorUser,
      action: 'CONNECTION_ID_LOOKUP_FAILED',
      moduleName: 'connection',
      description: 'Connection ID lookup failed (inactive, expired, or unknown)',
      metadata: { ip: req?.ip || null },
    });
    throw new ConnectionInviteError(
      'Invalid or expired Company Connection ID.',
      404,
      'INVALID_CONNECTION_ID'
    );
  }

  const company = await Company.findById(invite.companyId)
    .select('companyName businessCategory address.city address.state address.country status')
    .lean();

  if (!company || company.status !== 'active') {
    await logSecurityEvent({
      actor: actorUser,
      action: 'CONNECTION_ID_LOOKUP_FAILED',
      moduleName: 'connection',
      description: 'Connection ID lookup blocked (company inactive)',
      metadata: { ip: req?.ip || null },
    });
    throw new ConnectionInviteError(
      'Invalid or expired Company Connection ID.',
      404,
      'INVALID_CONNECTION_ID'
    );
  }

  await logSecurityEvent({
    actor: actorUser,
    companyId: company._id,
    action: 'CONNECTION_ID_LOOKUP_SUCCEEDED',
    moduleName: 'connection',
    description: 'Verified Staff previewed company identity via Connection ID',
    targetId: invite._id,
    metadata: { version: invite.version },
  });

  const location = [company.address?.city, company.address?.state, company.address?.country]
    .filter(Boolean)
    .join(', ');

  return {
    companyPreview: {
      companyName: company.companyName,
      businessCategory: company.businessCategory || 'General retail',
      location: location || 'Verified Business',
    },
    inviteMeta: {
      codeHint: invite.codeHint,
      expiresAt: invite.expiresAt || null,
    },
    connected: false,
  };
}

module.exports = {
  ConnectionInviteError,
  getCompanyConnectionIdSummary,
  generateCompanyConnectionId,
  rotateCompanyConnectionId,
  revokeCompanyConnectionId,
  lookupCompanyByConnectionCode,
};
