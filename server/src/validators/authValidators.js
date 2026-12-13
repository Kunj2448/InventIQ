const { z } = require('zod');
const { MIN_PASSWORD_LENGTH, MAX_PASSWORD_BYTES } = require('../utils/passwordPolicy');

const emailField = z
  .string({ required_error: 'Email address is required' })
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address')
  .max(254, 'Email address is too long');

const loginSchema = z.object({
  email: emailField,
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required')
    .max(128, 'Password is too long'),
});

const bcryptSafePassword = (label = 'Password') =>
  z
    .string({ required_error: `${label} is required` })
    .min(MIN_PASSWORD_LENGTH, `${label} must be at least ${MIN_PASSWORD_LENGTH} characters long`)
    .max(MAX_PASSWORD_BYTES, `${label} cannot exceed ${MAX_PASSWORD_BYTES} characters`)
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= MAX_PASSWORD_BYTES,
      `${label} cannot exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`
    );

const registerSchema = z.object({
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters long')
    .max(100, 'Full name cannot exceed 100 characters'),
  email: emailField,
  password: bcryptSafePassword('Password'),
  phone: z
    .string({ required_error: 'Phone number is required' })
    .trim()
    .min(5, 'Please provide a valid phone number')
    .max(30, 'Phone number is too long'),
  role: z.enum(['admin', 'staff']).optional().default('staff'),
});

const createStaffSchema = z.object({
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters long')
    .max(100, 'Full name cannot exceed 100 characters'),
  email: emailField,
  password: bcryptSafePassword('Password'),
  phone: z
    .string({ required_error: 'Phone number is required' })
    .trim()
    .min(5, 'Please provide a valid phone number')
    .max(30, 'Phone number is too long'),
  role: z.enum(['admin', 'staff']).optional().default('staff'),
  employeeId: z.string().trim().max(50).optional(),
  isActive: z.boolean().optional(),
});

const updateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: emailField.optional(),
  phone: z.string().trim().min(5).max(30).optional(),
  role: z.enum(['admin', 'staff']).optional(),
  employeeId: z.string().trim().max(50).optional(),
  isActive: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: bcryptSafePassword('New password'),
});

const changePasswordSchema = z.object({
  currentPassword: z
    .string({ required_error: 'Current password is required' })
    .min(1, 'Current password is required')
    .max(200, 'Current password is too long'),
  newPassword: bcryptSafePassword('New password'),
});

const recoverPasswordWithCodeSchema = z
  .object({
    email: emailField,
    recoveryCode: z
      .string({ required_error: 'Recovery code is required' })
      .trim()
      .min(8, 'Invalid recovery code format')
      .max(64, 'Invalid recovery code format'),
    newPassword: bcryptSafePassword('New password'),
    confirmPassword: z.string({ required_error: 'Confirm password is required' }),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Password confirmation does not match.',
    path: ['confirmPassword'],
  });

const regenerateRecoveryCodesSchema = z.object({
  currentPassword: z
    .string({ required_error: 'Current password is required' })
    .min(1, 'Current password is required')
    .max(200, 'Current password is too long'),
});

module.exports = {
  loginSchema,
  registerSchema,
  createStaffSchema,
  updateStaffSchema,
  resetPasswordSchema,
  changePasswordSchema,
  recoverPasswordWithCodeSchema,
  regenerateRecoveryCodesSchema,
};
