const User = require('../models/User');
const PlatformSetting = require('../models/PlatformSetting');
const { validateCompanyAdminPassword } = require('../utils/passwordPolicy');
const { generateRecoveryCodes } = require('../utils/recoveryCodes');
const { logSecurityEvent } = require('../utils/securityLogger');

const ALLOWED_PUBLIC_ACCOUNT_TYPES = new Set(['company_admin', 'staff']);

async function registerPublicAccount({
  accountType,
  fullName,
  email,
  phone,
  password,
  confirmPassword,
  termsVersion,
  session = null,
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

  const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (existing) {
    return {
      errorStatus: 409,
      errorMessage: 'An account with this email already exists. Please sign in or use a recovery code.',
    };
  }

  const { plaintextCodes, codeHashes } = generateRecoveryCodes();
  const now = new Date();

  let user;
  try {
    const [created] = await User.create(
      [
        {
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
          termsAcceptedAt: now,
          termsVersion: termsVersion || 'v3.0',
          passwordRecoveryCodeHashes: codeHashes,
          passwordRecoveryCodesGeneratedAt: now,
          passwordRecoveryCodesAcknowledgedAt: null,
        },
      ],
      session ? { session } : {}
    );
    user = created;
  } catch (err) {
    if (err && err.code === 11000) {
      return {
        errorStatus: 409,
        errorMessage: 'An account with this email already exists. Please sign in or use a recovery code.',
      };
    }
    throw err;
  }

  await logSecurityEvent({
    actor: user,
    action: accountType === 'staff' ? 'STAFF_REGISTERED' : 'COMPANY_ADMIN_REGISTERED',
    moduleName: 'auth',
    description: `${accountType === 'staff' ? 'Staff' : 'Company Admin'} account registered without external email verification`,
    metadata: { accountType },
    session,
  });

  return {
    user,
    recoveryCodes: plaintextCodes,
    emailVerificationRequired: false,
  };
}

module.exports = {
  ALLOWED_PUBLIC_ACCOUNT_TYPES,
  registerPublicAccount,
};
