const { z } = require('zod');

const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100).optional(),
    phone: z
      .string()
      .trim()
      .max(30, 'Phone number cannot exceed 30 characters')
      .optional()
      .or(z.literal('')),
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: 'Provide at least one profile field to update.',
  });

const notificationPrefsSchema = z
  .object({
    emailConnectionUpdates: z.boolean().optional(),
    emailOperationalAlerts: z.boolean().optional(),
    inAppOperationalAlerts: z.boolean().optional(),
    inAppAnnouncements: z.boolean().optional(),
  })
  .strict();

const updateSettingsSchema = z
  .object({
    theme: z.enum(['light', 'dark', 'system']).optional(),
    compactView: z.boolean().optional(),
    notificationPreferences: notificationPrefsSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.theme !== undefined ||
      data.compactView !== undefined ||
      data.notificationPreferences !== undefined,
    {
      message: 'Provide at least one preference to update.',
    }
  );

const changeAccountPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(12, 'New password must be at least 12 characters long'),
    confirmPassword: z.string().min(1, 'Password confirmation is required'),
  })
  .strict();

module.exports = {
  updateProfileSchema,
  updateSettingsSchema,
  changeAccountPasswordSchema,
};
