const { z } = require('zod');

const SUSPENSION_REASON_CATEGORIES = [
  'security_investigation',
  'policy_violation',
  'suspicious_activity',
  'administrative_restriction',
  'company_requested',
  'other',
];

const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'Reason must be at least 3 characters.').max(300, 'Reason cannot exceed 300 characters.'),
  reasonCategory: z.enum(SUSPENSION_REASON_CATEGORIES).optional(),
  internalNote: z.string().trim().max(500, 'Internal note cannot exceed 500 characters.').optional(),
});

const optionalReasonSchema = z.object({
  reason: z.string().trim().max(300, 'Reason cannot exceed 300 characters.').optional(),
});

const revokeSessionSchema = z.object({
  confirmCurrentSession: z.boolean().optional(),
  reason: z.string().trim().max(200).optional(),
});

const bulkRevokeSessionsSchema = z.object({
  sessionIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid session ID.')).min(1).max(100),
  confirm: z.literal(true, { message: 'Explicit confirmation is required.' }),
  confirmCurrentSession: z.boolean().optional(),
  reason: z.string().trim().max(200).optional(),
});

const updatePlatformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(100).optional(),
  allowCompanyRegistration: z.boolean().optional(),
  allowStaffRegistration: z.boolean().optional(),
  requireEmailVerification: z.boolean().optional(),
  requireSuperAdminMfa: z.boolean().optional(),
  connectionRequestExpiryHours: z.number().int().min(1).max(720).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(300, 'Maintenance message cannot exceed 300 characters.').optional(),
});

const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Announcement title must be at least 3 characters.').max(120),
  message: z.string().trim().min(5, 'Announcement message must be at least 5 characters.').max(500),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
});

const updatePlatformProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100).optional(),
  phone: z.string().trim().min(7, 'Phone number is too short.').max(25).optional(),
});

module.exports = {
  SUSPENSION_REASON_CATEGORIES,
  reasonSchema,
  optionalReasonSchema,
  revokeSessionSchema,
  bulkRevokeSessionsSchema,
  updatePlatformSettingsSchema,
  updatePlatformProfileSchema,
  announcementSchema,
};
