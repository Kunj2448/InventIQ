const { z } = require('zod');

const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'Reason must be at least 3 characters.').max(300, 'Reason cannot exceed 300 characters.'),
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
});

const updatePlatformProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100).optional(),
  phone: z.string().trim().min(7, 'Phone number is too short.').max(25).optional(),
});

module.exports = {
  reasonSchema,
  optionalReasonSchema,
  revokeSessionSchema,
  bulkRevokeSessionsSchema,
  updatePlatformSettingsSchema,
  updatePlatformProfileSchema,
};
