const User = require('../models/User');
const EmailVerificationToken = require('../models/EmailVerificationToken');
const PlatformSetting = require('../models/PlatformSetting');
const { validateCompanyAdminPassword } = require('../utils/passwordPolicy');
const { sendVerificationEmail } = require('./emailService');
const { logSecurityEvent } = require('../utils/securityLogger');

const RESEND_COOLDOWN_MS = 60 * 1000;
const ALLOWED_PUBLIC_ACCOUNT_TYPES = new Set(['company_admin', 'staff']);

function getVerificationTtlSeconds() {
  return Math.max(300, Number(process.env.EMAIL_VERIFICATION_TTL) || 3600);
}

async function issueAndDeliverVerificationEmail(user) {
  const now = new Date();
  const ttlSeconds = getVerificationTtlSeconds();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

  // Atomically invalidate any prior unconsumed verification tokens for this user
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
      accountType: user.accountType || 'company_admin',
    });
  } catch (err) {
    emailDeliveryStatus = 'delivery_failed_retry_available';
    await logSecurityEvent({
      actor: user,
      action: 'EMAIL_VERIFICATION_DELIVERY_FAILED',
      moduleName: 'auth',
      description: 'Verification email provider delivery failed',
      metadata: { reason: err.message, accountType: user.accountType || null },
    });
  }

  return { emailDeliveryStatus, expiresAt };
}

function buildGenericRegistrationSuccess(res) {
  return res.status(201).json({
    success: true,
    message: 'If this email is eligible, verification instructions have been sent.',
    data: {
      registrationAccepted: true,
      emailVerificationRequired: true,
    },
  });
}

async function registerPublicAccount({
  accountType,
  fullName,
  email,
  phone,
  password,
  confirmPassword,
  termsVersion,
  req,
}) {
  if (!ALLOWED_PUBLIC_ACCOUNT_TYPES.has(accountType)) {
    return { errorStatus: 400, errorMessage: 'Invalid public registration account type.' };
  }

  const platformSettings = await PlatformSetting.findOne({ singletonKey: 'platform' }).lean();
  if (platformSettings?.maintenanceMode) {
    return {
      errorStatus: 503,
      errorMessage: 'Platform is currently in maintenance mode. New registrations are temporarily paused.',
    };
  }
  if (accountType === 'company_admin' && platformSettings?.allowCompanyRegistration === false) {
    return {
      errorStatus: 403,
      errorMessage: 'Company Admin registration is currently disabled by platform policy.',
    };
  }
  if (accountType === 'staff' && platformSettings?.allowStaffRegistration === false) {
    return {
      errorStatus: 403,
      errorMessage: 'Staff registration is currently disabled by platform policy.',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const pwCheck = validateCompanyAdminPassword(password);
  if (!pwCheck.valid) {
    return { errorStatus: 400, errorMessage: pwCheck.message };
  }
  if (password !== confirmPassword) {
    return { errorStatus: 400, errorMessage: 'Password confirmation does not match.' };
  }

  const existing = await User.findOne({ email: normalizedEmail })
    .select('_id platformRole accountType emailVerifiedAt accountStatus fullName email')
    .lean();

  if (existing) {
    // Non-enumerating duplicate handling: never disclose Super Admin, Staff vs Company Admin, or account status.
    // Only resend if it matches the exact same unverified active account type and passes cooldown.
    if (
      existing.platformRole === 'user' &&
      existing.accountType === accountType &&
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

    return { genericAccepted: true };
  }

  let user;
  try {
    user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: phone ? phone.trim() : '+00 00000 00000',
      password,
      role: accountType === 'company_admin' ? 'admin' : 'staff',
      employeeId: '',
      platformRole: 'user',
      accountType,
      emailVerifiedAt: null,
      accountStatus: 'active',
      isActive: true,
      termsAcceptedAt: new Date(),
      termsVersion: termsVersion || 'v3.0-draft',
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return { genericAccepted: true };
    }
    throw err;
  }

  const isStaff = accountType === 'staff';
  await logSecurityEvent({
    actor: user,
    action: isStaff ? 'STAFF_REGISTERED' : 'COMPANY_ADMIN_REGISTERED',
    moduleName: 'auth',
    description: isStaff
      ? 'New Staff account registered (unverified, unconnected)'
      : 'New Company Admin account registered (unverified)',
    metadata: { accountType, ip: req?.ip || null },
  });

  const { emailDeliveryStatus } = await issueAndDeliverVerificationEmail(user);

  await logSecurityEvent({
    actor: user,
    action: isStaff ? 'STAFF_EMAIL_VERIFICATION_REQUESTED' : 'EMAIL_VERIFICATION_REQUESTED',
    moduleName: 'auth',
    description: 'Email verification challenge issued',
    metadata: { emailDeliveryStatus, accountType },
  });

  return {
    created: true,
    emailDeliveryStatus,
    user: {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      platformRole: user.platformRole,
      accountType: user.accountType,
      emailVerified: false,
    },
  };
}

module.exports = {
  RESEND_COOLDOWN_MS,
  getVerificationTtlSeconds,
  issueAndDeliverVerificationEmail,
  buildGenericRegistrationSuccess,
  registerPublicAccount,
};
