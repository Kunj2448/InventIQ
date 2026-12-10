const Setting = require('../models/Setting');
const User = require('../models/User');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { getSecurityPolicies } = require('../utils/securityPolicy');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');

async function resolveScopedCompanyId(req) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ allowAutoTestCompany: true }))
  );
}

// Helper to retrieve or initialize company-scoped settings document
const getCompanySettings = async (companyId) => {
  let settings = await Setting.findOne({ companyId });
  if (!settings) {
    settings = await Setting.create({ companyId });
  }
  return settings;
};

/**
 * @desc    Get all global system settings
 * @route   GET /api/settings
 * @access  Protected (Admin only)
 */
const getSettings = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    const settings = await getCompanySettings(companyId);
    return sendSuccess(res, 'System settings fetched successfully', { settings });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Business Profile
 * @route   PUT /api/settings/business-profile
 * @access  Protected (Admin only)
 */
const updateBusinessProfile = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    const settings = await getCompanySettings(companyId);
    const {
      businessName,
      businessLogo,
      ownerName,
      email,
      phone,
      gstNumber,
      address,
      city,
      state,
      country,
      postalCode,
      currency,
      currencySymbol,
      timeZone,
    } = req.body;

    if (businessName) settings.businessName = businessName.trim();
    if (businessLogo !== undefined) settings.businessLogo = businessLogo.trim();
    if (ownerName !== undefined) settings.ownerName = ownerName.trim();
    if (email !== undefined) settings.email = email.trim().toLowerCase();
    if (phone !== undefined) settings.phone = phone.trim();
    if (gstNumber !== undefined) settings.gstNumber = gstNumber.trim().toUpperCase();
    if (address !== undefined) settings.address = address.trim();
    if (city !== undefined) settings.city = city.trim();
    if (state !== undefined) settings.state = state.trim();
    if (country !== undefined) settings.country = country.trim();
    if (postalCode !== undefined) settings.postalCode = postalCode.trim();
    if (currency !== undefined) settings.currency = currency.trim();
    if (currencySymbol !== undefined) settings.currencySymbol = currencySymbol.trim();
    if (timeZone !== undefined) settings.timeZone = timeZone.trim();

    await settings.save();

    return sendSuccess(res, 'Business profile updated successfully', { settings });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Invoice Settings
 * @route   PUT /api/settings/invoice
 * @access  Protected (Admin only)
 */
const updateInvoiceSettings = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    const settings = await getCompanySettings(companyId);
    const {
      invoicePrefix,
      startingInvoiceNumber,
      purchasePrefix,
      invoiceFooter,
      showLogoOnInvoice,
    } = req.body;

    if (invoicePrefix !== undefined) settings.invoicePrefix = invoicePrefix.trim().toUpperCase();
    if (startingInvoiceNumber !== undefined) settings.startingInvoiceNumber = Number(startingInvoiceNumber);
    if (purchasePrefix !== undefined) settings.purchasePrefix = purchasePrefix.trim().toUpperCase();
    if (invoiceFooter !== undefined) settings.invoiceFooter = invoiceFooter.trim();
    if (showLogoOnInvoice !== undefined) settings.showLogoOnInvoice = Boolean(showLogoOnInvoice);

    await settings.save();

    return sendSuccess(res, 'Invoice settings updated successfully', { settings });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update System Preferences
 * @route   PUT /api/settings/preferences
 * @access  Protected (Admin only)
 */
const updatePreferences = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    const settings = await getCompanySettings(companyId);
    const { dateFormat, timeFormat, language, theme, pageSize } = req.body;

    if (dateFormat && ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'].includes(dateFormat)) {
      settings.dateFormat = dateFormat;
    }
    if (timeFormat && ['12h', '24h'].includes(timeFormat)) {
      settings.timeFormat = timeFormat;
    }
    if (language) settings.language = language;
    if (theme && ['light', 'dark', 'system'].includes(theme)) {
      settings.theme = theme;
    }
    if (pageSize) settings.pageSize = Number(pageSize);

    await settings.save();

    return sendSuccess(res, 'System preferences updated successfully', { settings });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Security Policies
 * @route   PUT /api/settings/security-policies
 * @access  Protected (Admin only)
 */
const updateSecuritySettings = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    const settings = await getCompanySettings(companyId);
    const { sessionTimeoutMinutes, minPasswordLength, maxLoginAttempts } = req.body;

    if (sessionTimeoutMinutes) settings.sessionTimeoutMinutes = Number(sessionTimeoutMinutes);
    if (minPasswordLength) settings.minPasswordLength = Number(minPasswordLength);
    if (maxLoginAttempts) settings.maxLoginAttempts = Number(maxLoginAttempts);

    await settings.save();

    const { logSecurityEvent } = require('../utils/securityLogger');
    await logSecurityEvent({
      actor: req.user,
      action: 'SECURITY_SETTINGS_UPDATED',
      moduleName: 'settings',
      description: 'Administrator updated security policies',
      metadata: {
        sessionTimeoutMinutes: settings.sessionTimeoutMinutes,
        minPasswordLength: settings.minPasswordLength,
        maxLoginAttempts: settings.maxLoginAttempts,
      },
    });

    return sendSuccess(res, 'Security policies updated successfully', { settings });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Change Admin Password
 * @route   PUT /api/settings/change-password
 * @access  Protected (Admin only)
 */
const changeAdminPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return sendError(res, 'Please provide both currentPassword and newPassword', 400);
    }

    const policies = await getSecurityPolicies();
    if (newPassword.length < policies.minPasswordLength) {
      return sendError(
        res,
        `New password must be at least ${policies.minPasswordLength} characters long`,
        400
      );
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return sendError(res, 'User account not found', 404);
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return sendError(res, 'Current password is incorrect', 400);
    }

    user.password = newPassword;
    await user.save();

    const Session = require('../models/Session');
    const { logSecurityEvent } = require('../utils/securityLogger');
    await Session.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'password_changed' } }
    );
    await logSecurityEvent({
      actor: req.user,
      action: 'PASSWORD_CHANGED',
      moduleName: 'settings',
      description: `Admin password changed for ${user.email}`,
      targetId: user._id,
    });

    return sendSuccess(res, 'Admin password changed successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSettings,
  updateBusinessProfile,
  updateInvoiceSettings,
  updatePreferences,
  updateSecuritySettings,
  changeAdminPassword,
};
