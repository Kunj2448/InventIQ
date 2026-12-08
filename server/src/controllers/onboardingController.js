const crypto = require('crypto');
const User = require('../models/User');
const Company = require('../models/Company');
const Membership = require('../models/Membership');
const Setting = require('../models/Setting');
const Counter = require('../models/Counter');
const Session = require('../models/Session');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const EmailVerificationToken = require('../models/EmailVerificationToken');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { validateCompanyAdminPassword } = require('../utils/passwordPolicy');
const { sendVerificationEmail } = require('../services/emailService');
const { runInTransaction } = require('../utils/transaction');
const { PERMISSION_VOCABULARY } = require('../utils/permissions');
const { resolveAuthContext, buildAuthResponse } = require('../services/authService');
const { logSecurityEvent } = require('../utils/securityLogger');

const RESEND_COOLDOWN_MS = 60 * 1000;

function getVerificationTtlSeconds() {
  return Math.max(300, Number(process.env.EMAIL_VERIFICATION_TTL) || 3600);
}

async function issueAndDeliverVerificationEmail(user) {
  const now = new Date();
  const ttlSeconds = getVerificationTtlSeconds();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

  // Invalidate any prior unconsumed verification tokens for this user
  await EmailVerificationToken.updateMany(
    { userId: user._id, purpose: 'email_verification', consumedAt: null },
    { $set: { consumedAt: now } }
  );

  const rawToken = EmailVerificationToken.generateRawToken();
  const tokenHash = EmailVerificationToken.hashToken(rawToken);

  await EmailVerificationToken.create({
    userId: user._id,
    tokenHash,
    purpose: 'email_verification',
    expiresAt,
  });

  let emailDeliveryStatus = 'sent';
  try {
    await sendVerificationEmail({
      toEmail: user.email,
      fullName: user.fullName,
      rawToken,
      ttlSeconds,
    });
  } catch (err) {
    emailDeliveryStatus = 'delivery_failed_retry_available';
    await logSecurityEvent({
      actor: user,
      action: 'EMAIL_VERIFICATION_DELIVERY_FAILED',
      moduleName: 'auth',
      description: 'Verification email provider delivery failed',
      metadata: { reason: err.message },
    });
  }

  return { emailDeliveryStatus, expiresAt };
}

/**
 * POST /api/auth/register/company-admin
 */
const registerCompanyAdmin = async (req, res, next) => {
  try {
    const { fullName, email, phone, password, confirmPassword, termsVersion } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const pwCheck = validateCompanyAdminPassword(password);
    if (!pwCheck.valid) {
      return sendError(res, pwCheck.message, 400);
    }
    if (password !== confirmPassword) {
      return sendError(res, 'Password confirmation does not match.', 400);
    }

    const existing = await User.findOne({ email: normalizedEmail })
      .select('_id platformRole accountType emailVerifiedAt accountStatus fullName email')
      .lean();

    if (existing) {
      // Generic non-enumerating response: never reveal Super Admin, Staff, or existing account status
      if (
        existing.platformRole === 'user' &&
        existing.accountType === 'company_admin' &&
        !existing.emailVerifiedAt &&
        existing.accountStatus === 'active'
      ) {
        const recentToken = await EmailVerificationToken.findOne({
          userId: existing._id,
          purpose: 'email_verification',
        })
          .sort({ createdAt: -1 })
          .lean();
        if (!recentToken || Date.now() - new Date(recentToken.createdAt).getTime() >= RESEND_COOLDOWN_MS) {
          await issueAndDeliverVerificationEmail(existing);
        }
      }

      return sendSuccess(
        res,
        'If this email is eligible, verification instructions have been sent.',
        {
          registrationAccepted: true,
          emailVerificationRequired: true,
        },
        201
      );
    }

    let user;
    try {
      user = await User.create({
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: phone ? phone.trim() : '+00 00000 00000',
        password,
        role: 'admin',
        platformRole: 'user',
        accountType: 'company_admin',
        emailVerifiedAt: null,
        accountStatus: 'active',
        isActive: true,
        termsAcceptedAt: new Date(),
        termsVersion: termsVersion || 'v3.0-draft',
      });
    } catch (err) {
      if (err && err.code === 11000) {
        return sendSuccess(
          res,
          'If this email is eligible, verification instructions have been sent.',
          {
            registrationAccepted: true,
            emailVerificationRequired: true,
          },
          201
        );
      }
      throw err;
    }

    await logSecurityEvent({
      actor: user,
      action: 'COMPANY_ADMIN_REGISTERED',
      moduleName: 'auth',
      description: 'New Company Admin account registered (unverified)',
      metadata: { accountType: 'company_admin' },
    });

    const { emailDeliveryStatus } = await issueAndDeliverVerificationEmail(user);

    await logSecurityEvent({
      actor: user,
      action: 'EMAIL_VERIFICATION_REQUESTED',
      moduleName: 'auth',
      description: 'Email verification challenge issued',
      metadata: { emailDeliveryStatus },
    });

    return sendSuccess(
      res,
      'Registration successful. Please verify your email address.',
      {
        registrationAccepted: true,
        emailVerificationRequired: true,
        emailDeliveryStatus,
        user: {
          id: String(user._id),
          fullName: user.fullName,
          email: user.email,
          platformRole: user.platformRole,
          accountType: user.accountType,
          emailVerified: false,
        },
      },
      201
    );
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/email/verify
 */
const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.body;
    const tokenHash = EmailVerificationToken.hashToken(token);
    const now = new Date();

    const consumed = await EmailVerificationToken.findOneAndUpdate(
      {
        tokenHash,
        purpose: 'email_verification',
        consumedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now } },
      { returnDocument: 'after' }
    );

    if (!consumed) {
      await logSecurityEvent({
        action: 'EMAIL_VERIFICATION_FAILED',
        moduleName: 'auth',
        description: 'Invalid, expired, or already consumed verification token',
        metadata: { ip: req.ip },
      });
      return res.status(400).json({
        success: false,
        code: 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN',
        message: 'Verification link is invalid or has expired.',
        data: null,
      });
    }

    const user = await User.findByIdAndUpdate(
      consumed.userId,
      { $set: { emailVerifiedAt: now } },
      { returnDocument: 'after' }
    );

    if (!user) {
      return sendError(res, 'Account not found.', 404);
    }

    await logSecurityEvent({
      actor: user,
      action: 'EMAIL_VERIFICATION_COMPLETED',
      moduleName: 'auth',
      description: 'User email address verified',
      metadata: { ip: req.ip },
    });

    const authContext = await resolveAuthContext(user, null);

    return sendSuccess(res, 'Email verified successfully.', {
      verified: true,
      accessState: authContext.accessState,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/email/resend
 */
const resendVerificationEmail = async (req, res, next) => {
  try {
    let targetUser = req.user || null;

    if (!targetUser && req.body?.email) {
      const normalized = req.body.email.trim().toLowerCase();
      targetUser = await User.findOne({ email: normalized });
    }

    if (!targetUser || targetUser.emailVerifiedAt || targetUser.platformRole === 'super_admin') {
      if (req.user && req.user.emailVerifiedAt) {
        return sendError(res, 'Email address is already verified.', 400);
      }
      return sendSuccess(res, 'If your account requires verification, a new email has been sent.', {
        resent: true,
      });
    }

    const latestToken = await EmailVerificationToken.findOne({
      userId: targetUser._id,
      purpose: 'email_verification',
    })
      .sort({ createdAt: -1 })
      .lean();

    if (latestToken) {
      const elapsedMs = Date.now() - new Date(latestToken.createdAt).getTime();
      if (elapsedMs < RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        if (req.user) {
          return res.status(429).json({
            success: false,
            code: 'VERIFICATION_RESEND_COOLDOWN',
            message: `Please wait ${retryAfterSeconds} seconds before requesting another email.`,
            data: { retryAfterSeconds },
          });
        }
        return sendSuccess(res, 'If your account requires verification, a new email has been sent.', {
          resent: true,
        });
      }
    }

    const { emailDeliveryStatus } = await issueAndDeliverVerificationEmail(targetUser);

    await logSecurityEvent({
      actor: targetUser,
      action: 'EMAIL_VERIFICATION_REQUESTED',
      moduleName: 'auth',
      description: 'Verification email resent',
      metadata: { emailDeliveryStatus },
    });

    return sendSuccess(res, 'Verification email sent.', {
      resent: true,
      emailDeliveryStatus,
      cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/onboarding/company
 * Atomic replica-set transaction creating Company + Owner Membership + Settings + Counters + Audit + Idempotency.
 */
const createCompanyOnboarding = async (req, res, next) => {
  try {
    const user = req.user;
    if (!user || user.accountType !== 'company_admin' || user.platformRole === 'super_admin') {
      return res.status(403).json({
        success: false,
        code: 'COMPANY_ADMIN_ACCOUNT_REQUIRED',
        message: 'Only verified Company Admin accounts can create a company workspace.',
        data: null,
      });
    }

    const idempotencyKey = String(req.headers['idempotency-key'] || '').trim().slice(0, 128);
    const canonicalPayload = JSON.stringify(req.body);
    const requestHash = crypto.createHash('sha256').update(canonicalPayload).digest('hex');

    if (idempotencyKey) {
      const existingIdem = await IdempotencyRecord.findOne({
        scopeKey: 'global',
        user: user._id,
        scope: 'company_create',
        key: idempotencyKey,
      }).lean();

      if (existingIdem) {
        if (existingIdem.requestHash !== requestHash) {
          return res.status(409).json({
            success: false,
            code: 'IDEMPOTENCY_CONFLICT',
            message: 'Idempotency-Key already used with a different onboarding payload.',
            data: null,
          });
        }
        if (existingIdem.status === 'completed' && existingIdem.responseBody) {
          return res.status(existingIdem.statusCode || 201).json(existingIdem.responseBody);
        }
      }
    }

    if (req.authContext?.accessState !== 'COMPANY_ONBOARDING_REQUIRED') {
      return res.status(403).json({
        success: false,
        code: 'COMPANY_ALREADY_EXISTS',
        message: 'A company workspace already exists for this account.',
        data: null,
      });
    }

    const {
      companyName,
      businessCategory,
      businessEmail,
      businessPhone,
      street,
      city,
      state,
      postalCode,
      country,
      gstNumber,
      currency,
      timeZone,
      dateFormat,
      invoicePrefix,
      purchasePrefix,
      lowStockThreshold,
      taxRegistered,
    } = req.body;

    let createdResult;
    try {
      createdResult = await runInTransaction(async (session) => {
        if (idempotencyKey) {
          await IdempotencyRecord.create(
            [
              {
                user: user._id,
                companyId: null,
                scopeKey: 'global',
                scope: 'company_create',
                key: idempotencyKey,
                requestHash,
                status: 'in_progress',
              },
            ],
            { session }
          );
        }

        const existingMembership = await Membership.findOne({
          userId: user._id,
          status: 'active',
        })
          .select('_id')
          .session(session)
          .lean();

        if (existingMembership) {
          const err = new Error('User already belongs to an active company workspace.');
          err.statusCode = 409;
          err.code = 'COMPANY_ALREADY_EXISTS';
          throw err;
        }

        const publicCompanyId = `CMP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

        const [company] = await Company.create(
          [
            {
              publicCompanyId,
              companyName,
              legalBusinessName: companyName,
              businessCategory,
              businessEmail: businessEmail || user.email,
              businessPhone: businessPhone || user.phone || '',
              gstNumber: taxRegistered ? String(gstNumber || '').toUpperCase() : '',
              address: {
                street: street || '',
                city: city || '',
                state: state || '',
                country: country || 'India',
                postalCode: postalCode || '',
              },
              ownerUserId: user._id,
              status: 'active',
              onboardingStatus: 'completed',
            },
          ],
          { session }
        );

        const [membership] = await Membership.create(
          [
            {
              companyId: company._id,
              userId: user._id,
              companyRole: 'company_admin',
              employeeId: 'EMP-001',
              permissions: [...PERMISSION_VOCABULARY],
              status: 'active',
              approvedBy: user._id,
              joinedAt: new Date(),
            },
          ],
          { session }
        );

        await Setting.create(
          [
            {
              companyId: company._id,
              businessName: companyName,
              ownerName: user.fullName,
              email: businessEmail || user.email,
              phone: businessPhone || user.phone || '',
              gstNumber: taxRegistered ? String(gstNumber || '').toUpperCase() : '',
              address: street || '',
              city: city || '',
              state: state || '',
              country: country || 'India',
              postalCode: postalCode || '',
              currency,
              currencySymbol: '₹',
              timeZone,
              dateFormat,
              invoicePrefix,
              startingInvoiceNumber: 1001,
              purchasePrefix,
            },
          ],
          { session }
        );

        await Counter.create(
          [
            { companyId: company._id, scope: 'sale_invoice', seq: 1000 },
            { companyId: company._id, scope: 'purchase_order', seq: 1000 },
            { companyId: company._id, scope: 'employee_seq', seq: 1 },
          ],
          { session, ordered: true }
        );

        if (req.sessionId) {
          await Session.updateOne(
            { _id: req.sessionId, user: user._id },
            {
              $set: {
                activeCompanyId: company._id,
                activeMembershipId: membership._id,
              },
            },
            { session }
          );
        }

        await logSecurityEvent({
          actor: user,
          companyId: company._id,
          action: 'COMPANY_CREATED',
          moduleName: 'company',
          description: `Company workspace created (${publicCompanyId})`,
          targetId: company._id,
          metadata: { publicCompanyId, businessCategory, lowStockThreshold },
          session,
        });

        return { company, membership };
      });
    } catch (err) {
      if (err && err.code === 11000) {
        return res.status(409).json({
          success: false,
          code: 'COMPANY_ALREADY_EXISTS',
          message: 'A company workspace already exists for this account.',
          data: null,
        });
      }
      throw err;
    }

    const authContext = await resolveAuthContext(user, req.session);
    const responsePayload = {
      success: true,
      message: 'Company workspace created successfully',
      data: buildAuthResponse(user, authContext, {
        company: {
          id: String(createdResult.company._id),
          publicCompanyId: createdResult.company.publicCompanyId,
          companyName: createdResult.company.companyName,
          businessCategory: createdResult.company.businessCategory,
        },
      }),
    };

    if (idempotencyKey) {
      await IdempotencyRecord.updateOne(
        { scopeKey: 'global', user: user._id, scope: 'company_create', key: idempotencyKey },
        { $set: { status: 'completed', statusCode: 201, responseBody: responsePayload } }
      );
    }

    return res.status(201).json(responsePayload);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerCompanyAdmin,
  verifyEmail,
  resendVerificationEmail,
  createCompanyOnboarding,
};
