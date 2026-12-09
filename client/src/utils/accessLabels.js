export function formatAccessStateLabel(accessState) {
  switch (accessState) {
    case 'PLATFORM_READY':
      return 'Platform Ready';
    case 'COMPANY_ADMIN_READY':
    case 'STAFF_READY':
      return 'Active Workspace';
    case 'COMPANY_ONBOARDING_REQUIRED':
      return 'Company Setup Required';
    case 'COMPANY_CONNECTION_REQUIRED':
      return 'Not Connected';
    case 'CONNECTION_PENDING':
      return 'Connection Pending';
    case 'EMAIL_VERIFICATION_REQUIRED':
      return 'Email Verification Required';
    case 'MFA_ENROLLMENT_REQUIRED':
      return 'MFA Enrollment Required';
    case 'MFA_VERIFICATION_REQUIRED':
      return 'MFA Verification Required';
    case 'COMPANY_SUSPENDED':
      return 'Company Suspended';
    case 'MEMBERSHIP_SUSPENDED':
      return 'Membership Suspended';
    case 'ACCOUNT_DISABLED':
      return 'Account Disabled';
    default:
      return 'Account Active';
  }
}

export function formatRoleLabel(role) {
  switch (role) {
    case 'company_admin':
      return 'Company Admin';
    case 'staff':
      return 'Staff';
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Administrator';
    default:
      return role ? String(role) : 'Member';
  }
}
