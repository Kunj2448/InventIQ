const crypto = require('crypto');
const User = require('../models/User');
const Company = require('../models/Company');
const Membership = require('../models/Membership');
const Setting = require('../models/Setting');
const Counter = require('../models/Counter');
const Session = require('../models/Session');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const CompanyInvite = require('../models/CompanyInvite');
const PlatformSetting = require('../models/PlatformSetting');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { runInTransaction } = require('../utils/transaction');
const { PERMISSION_VOCABULARY } = require('../utils/permissions');
const { resolveAuthContext, buildAuthResponse } = require('../services/authService');
const { logSecurityEvent } = require('../utils/securityLogger');
const { createPlatformNotification } = require('../services/notificationService');
const { registerPublicAccount } = require('../services/registrationService');

async function handlePublicRegistration(accountType, req, res, next) {
  try {
    const hasInlineCompany = accountType === 'company_admin' && Boolean(req.body.companyName);

    if (!hasInlineCompany) {
      const result = await registerPublicAccount({
        accountType,
        fullName: req.body.fullName,
        email: req.body.email,
        phone: req.body.phone,
        password: req.body.password,
        confirmPassword: req.body.confirmPassword,
        termsVersion: req.body.termsVersion,
      });

      if (result.errorStatus) {
        return sendError(res, result.errorMessage, result.errorStatus);
      }

      return sendSuccess(
        res,
        'Account created successfully. Save your recovery codes and sign in.',
        {
          registrationAccepted: true,
          emailVerificationRequired: false,
          user: result.user,
          recoveryCodes: result.recoveryCodes,
        },
        201
      );
    }

    // Transactional Company Admin + Company Workspace + Owner Membership + Settings + Connection ID creation
    const txResult = await runInTransaction(async (session) => {
      const result = await registerPublicAccount({
        accountType: 'company_admin',
        fullName: req.body.fullName,
        email: req.body.email,
        phone: req.body.phone,
        password: req.body.password,
        confirmPassword: req.body.confirmPassword,
        termsVersion: req.body.termsVersion,
        session,
      });

      if (result.errorStatus) {
        const err = new Error(result.errorMessage);
        err.statusCode = result.errorStatus;
        throw err;
      }

      const user = result.user;
      const publicCompanyId = `CMP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const companyName = req.body.companyName.trim();
      const businessCategory = req.body.businessCategory || 'General retail';

      const [company] = await Company.create(
        [
          {
            publicCompanyId,
            companyName,
            legalBusinessName: companyName,
            businessCategory,
            businessEmail: req.body.businessEmail || user.email,
            businessPhone: req.body.businessPhone || user.phone || '',
            gstNumber: req.body.taxRegistered ? String(req.body.gstNumber || '').toUpperCase() : '',
            address: {
              street: req.body.street || '',
              city: req.body.city || '',
              state: req.body.state || '',
              country: req.body.country || 'India',
              postalCode: req.body.postalCode || '',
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
            employeeId: 'OWN-0001',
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
            email: req.body.businessEmail || user.email,
            phone: req.body.businessPhone || user.phone || '',
            gstNumber: req.body.taxRegistered ? String(req.body.gstNumber || '').toUpperCase() : '',
            address: req.body.street || '',
            city: req.body.city || '',
            state: req.body.state || '',
            country: req.body.country || 'India',
            postalCode: req.body.postalCode || '',
            currency: req.body.currency || 'INR',
            currencySymbol: '₹',
            timeZone: req.body.timeZone || 'Asia/Kolkata',
            dateFormat: req.body.dateFormat || 'DD/MM/YYYY',
            invoicePrefix: req.body.invoicePrefix || 'INV-2026-',
            startingInvoiceNumber: 1001,
            purchasePrefix: req.body.purchasePrefix || 'PUR-2026-',
          },
        ],
        { session }
      );

      await Counter.create(
        [
          { companyId: company._id, scope: 'sale_invoice', seq: 1000 },
          { companyId: company._id, scope: 'purchase_order', seq: 1000 },
          { companyId: company._id, scope: 'employee', seq: 0 },
          { companyId: company._id, scope: 'employee_seq', seq: 1 },
        ],
        { session, ordered: true }
      );

      const rawConnectionCode = CompanyInvite.generateConnectionCode();
      await CompanyInvite.create(
        [
          {
            companyId: company._id,
            codeDigest: CompanyInvite.hashConnectionCode(rawConnectionCode),
            codeHint: CompanyInvite.buildCodeHint(rawConnectionCode),
            status: 'active',
            version: 1,
            createdBy: user._id,
          },
        ],
        { session }
      );

      await logSecurityEvent({
        actor: user,
        companyId: company._id,
        action: 'COMPANY_CREATED',
        moduleName: 'company',
        description: `Company workspace created during registration (${publicCompanyId})`,
        targetId: company._id,
        metadata: { publicCompanyId, businessCategory },
        session,
      });

      return {
        user,
        company,
        membership,
        connectionCode: rawConnectionCode,
        recoveryCodes: result.recoveryCodes,
      };
    });

    await createPlatformNotification({
      title: 'New Company Workspace Created',
      message: `${txResult.company.companyName} (${txResult.company.publicCompanyId}) completed onboarding.`,
      type: 'info',
      priority: 'low',
      module: 'platform',
      targetPath: `/platform/companies/${String(txResult.company._id)}`,
      createdBy: txResult.user._id,
    });

    return sendSuccess(
      res,
      'Company Admin account and workspace created successfully.',
      {
        registrationAccepted: true,
        emailVerificationRequired: false,
        user: txResult.user,
        company: {
          id: String(txResult.company._id),
          publicCompanyId: txResult.company.publicCompanyId,
          companyName: txResult.company.companyName,
          status: txResult.company.status,
        },
        connectionCode: txResult.connectionCode,
        recoveryCodes: txResult.recoveryCodes,
      },
      201
    );
  } catch (error) {
    if (error && error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
}

/**
 * POST /api/auth/register/company-admin
 */
const registerCompanyAdmin = async (req, res, next) =>
  handlePublicRegistration('company_admin', req, res, next);

/**
 * POST /api/auth/register/staff
 */
const registerStaff = async (req, res, next) =>
  handlePublicRegistration('staff', req, res, next);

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
              employeeId: 'OWN-0001',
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

        await createPlatformNotification(
          {
            title: 'New Company Workspace Created',
            message: `${company.companyName} (${publicCompanyId}) completed workspace onboarding.`,
            type: 'info',
            priority: 'low',
            module: 'platform',
            targetPath: `/platform/companies/${company._id}`,
            dedupKey: `platform-company-created:${company._id}`,
            createdBy: user._id,
          },
          session
        );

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

const getRegistrationStatus = async (req, res, next) => {
  try {
    const settings = await PlatformSetting.findOne({ singletonKey: 'platform' })
      .select('allowCompanyRegistration allowStaffRegistration maintenanceMode maintenanceMessage')
      .lean();
    return sendSuccess(res, 'Registration availability fetched', {
      allowCompanyRegistration: settings?.allowCompanyRegistration ?? true,
      allowStaffRegistration: settings?.allowStaffRegistration ?? true,
      maintenanceMode: Boolean(settings?.maintenanceMode),
      maintenanceMessage:
        settings?.maintenanceMessage ||
        'Platform is currently in maintenance mode. New registrations are temporarily paused.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRegistrationStatus,
  registerCompanyAdmin,
  registerStaff,
  createCompanyOnboarding,
};
