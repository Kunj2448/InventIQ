const { z } = require('zod');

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

const registerSchema = z.object({
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters long')
    .max(100, 'Full name cannot exceed 100 characters'),
  email: emailField,
  password: z
    .string({ required_error: 'Password is required' })
    .min(6, 'Password must be at least 6 characters long')
    .max(128, 'Password cannot exceed 128 characters'),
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
  password: z
    .string({ required_error: 'Password is required' })
    .min(6, 'Password must be at least 6 characters long')
    .max(128, 'Password cannot exceed 128 characters'),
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
  newPassword: z
    .string({ required_error: 'New password is required' })
    .min(6, 'New password must be at least 6 characters long')
    .max(128, 'New password cannot exceed 128 characters'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Current password is required' }).min(1),
  newPassword: z
    .string({ required_error: 'New password is required' })
    .min(6, 'New password must be at least 6 characters long')
    .max(128, 'New password cannot exceed 128 characters'),
});

module.exports = {
  loginSchema,
  registerSchema,
  createStaffSchema,
  updateStaffSchema,
  resetPasswordSchema,
  changePasswordSchema,
};
