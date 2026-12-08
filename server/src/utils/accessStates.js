const ACCESS_STATES = Object.freeze({
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  EMAIL_VERIFICATION_REQUIRED: 'EMAIL_VERIFICATION_REQUIRED',
  MFA_ENROLLMENT_REQUIRED: 'MFA_ENROLLMENT_REQUIRED',
  MFA_VERIFICATION_REQUIRED: 'MFA_VERIFICATION_REQUIRED',
  PLATFORM_READY: 'PLATFORM_READY',
  COMPANY_ONBOARDING_REQUIRED: 'COMPANY_ONBOARDING_REQUIRED',
  COMPANY_CONNECTION_REQUIRED: 'COMPANY_CONNECTION_REQUIRED',
  CONNECTION_PENDING: 'CONNECTION_PENDING',
  COMPANY_SUSPENDED: 'COMPANY_SUSPENDED',
  MEMBERSHIP_SUSPENDED: 'MEMBERSHIP_SUSPENDED',
  COMPANY_ADMIN_READY: 'COMPANY_ADMIN_READY',
  STAFF_READY: 'STAFF_READY',
});

const BUSINESS_READY_STATES = new Set([
  ACCESS_STATES.COMPANY_ADMIN_READY,
  ACCESS_STATES.STAFF_READY,
]);

/**
 * Deterministic account access state resolver.
 * Precedence:
 * 1. Disabled/suspended global user account -> ACCOUNT_DISABLED
 * 2. Super Admin -> MFA_ENROLLMENT_REQUIRED | MFA_VERIFICATION_REQUIRED | PLATFORM_READY
 * 3. Unverified email -> EMAIL_VERIFICATION_REQUIRED
 * 4. Company / Membership status checks (Company suspension overrides active membership; revoked membership grants no access)
 * 5. Active membership -> COMPANY_ADMIN_READY | STAFF_READY
 * 6. Unconnected user -> CONNECTION_PENDING | COMPANY_ONBOARDING_REQUIRED | COMPANY_CONNECTION_REQUIRED
 */
function resolveAccessState({
  user,
  session = null,
  membership = null,
  company = null,
  hasPendingConnection = false,
}) {
  if (!user || !user.isActive || user.accountStatus === 'suspended') {
    return ACCESS_STATES.ACCOUNT_DISABLED;
  }

  if (user.platformRole === 'super_admin') {
    if (!user.mfaEnabled) {
      return ACCESS_STATES.MFA_ENROLLMENT_REQUIRED;
    }
    if (!session?.mfaVerified) {
      return ACCESS_STATES.MFA_VERIFICATION_REQUIRED;
    }
    return ACCESS_STATES.PLATFORM_READY;
  }

  if (!user.emailVerifiedAt) {
    return ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED;
  }

  if (membership) {
    if (membership.status === 'suspended') {
      if (company && (company.status === 'suspended' || company.status === 'archived')) {
        return ACCESS_STATES.COMPANY_SUSPENDED;
      }
      return ACCESS_STATES.MEMBERSHIP_SUSPENDED;
    }

    if (membership.status === 'active') {
      if (!company || company.status === 'suspended' || company.status === 'archived') {
        return ACCESS_STATES.COMPANY_SUSPENDED;
      }
      if (membership.companyRole === 'company_admin') {
        return ACCESS_STATES.COMPANY_ADMIN_READY;
      }
      return ACCESS_STATES.STAFF_READY;
    }
    // revoked membership falls through to unconnected/pending checks
  }

  if (hasPendingConnection) {
    return ACCESS_STATES.CONNECTION_PENDING;
  }

  if (user.accountType === 'company_admin') {
    return ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED;
  }

  return ACCESS_STATES.COMPANY_CONNECTION_REQUIRED;
}

module.exports = {
  ACCESS_STATES,
  BUSINESS_READY_STATES,
  resolveAccessState,
};
