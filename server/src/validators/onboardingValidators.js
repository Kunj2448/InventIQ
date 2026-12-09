const { z } = require('zod');

const BUSINESS_CATEGORIES = [
  'Electronics',
  'Mobile accessories',
  'Grocery',
  'Clothing',
  'Pharmacy',
  'Hardware',
  'Stationery',
  'General retail',
  'Wholesale',
  'Other',
];

const publicRegisterSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Please provide a valid email address').max(160),
    phone: z.string().trim().max(30).optional().or(z.literal('')),
    password: z.string().min(12, 'Password must be at least 12 characters long'),
    confirmPassword: z.string().min(1, 'Password confirmation is required'),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms and privacy policy.' }),
    }),
    termsVersion: z.string().trim().max(40).optional(),
  })
  .strict();

const companyAdminRegisterSchema = publicRegisterSchema;
const staffRegisterSchema = publicRegisterSchema;

const emailVerifySchema = z
  .object({
    token: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/i, 'Invalid verification token format.'),
  })
  .strict();

const emailResendSchema = z
  .object({
    email: z.string().trim().email('Please provide a valid email address').max(160).optional(),
  })
  .strict();

const companyOnboardingSchema = z
  .object({
    companyName: z.string().trim().min(2, 'Company name must be at least 2 characters').max(120),
    businessCategory: z.enum(BUSINESS_CATEGORIES).default('General retail'),
    businessEmail: z.string().trim().email('Invalid business email').max(160).optional().or(z.literal('')),
    businessPhone: z.string().trim().max(30).optional().or(z.literal('')),
    street: z.string().trim().max(200).optional().or(z.literal('')),
    city: z.string().trim().max(80).optional().or(z.literal('')),
    state: z.string().trim().max(80).optional().or(z.literal('')),
    postalCode: z.string().trim().max(20).optional().or(z.literal('')),
    country: z.string().trim().max(80).default('India'),
    gstNumber: z.string().trim().max(30).optional().or(z.literal('')),
    currency: z.enum(['INR']).default('INR'),
    timeZone: z.enum(['Asia/Kolkata']).default('Asia/Kolkata'),
    dateFormat: z.enum(['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY']).default('DD/MM/YYYY'),
    invoicePrefix: z.string().trim().min(1).max(20).default('INV-2026-'),
    purchasePrefix: z.string().trim().min(1).max(20).default('PUR-2026-'),
    lowStockThreshold: z.coerce.number().int().min(0).max(10000).default(5),
    taxRegistered: z.boolean().default(false),
  })
  .strict();

module.exports = {
  BUSINESS_CATEGORIES,
  publicRegisterSchema,
  companyAdminRegisterSchema,
  staffRegisterSchema,
  emailVerifySchema,
  emailResendSchema,
  companyOnboardingSchema,
};
