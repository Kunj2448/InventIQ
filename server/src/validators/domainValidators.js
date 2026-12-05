const { z } = require('zod');

const objectIdSchema = z
  .string({ required_error: 'ID is required' })
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const emailSchema = z
  .string({ required_error: 'Email address is required' })
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address')
  .max(254);

const productCreateSchema = z.object({
  productName: z.string({ required_error: 'Product name is required' }).trim().min(2).max(120),
  sku: z.string({ required_error: 'SKU is required' }).trim().min(1).max(60),
  barcode: z.string().trim().max(80).optional().default(''),
  category: objectIdSchema,
  supplier: objectIdSchema,
  purchasePrice: z.coerce.number().finite().min(0, 'Purchase price cannot be negative'),
  sellingPrice: z.coerce.number().finite().min(0, 'Selling price cannot be negative'),
  stockQuantity: z.coerce.number().finite().min(0).optional().default(0),
  minimumStock: z.coerce.number().finite().min(0).optional().default(5),
  unit: z
    .enum(['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'pack', 'unit', 'meter', 'other'])
    .optional()
    .default('pcs'),
  image: z.string().trim().max(500).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional(),
  status: z.enum(['active', 'archived']).optional(),
});

const productUpdateSchema = productCreateSchema.partial();

const productBulkActionSchema = z.object({
  action: z.enum(['archive', 'restore', 'assign_category']),
  productIds: z.array(objectIdSchema).min(1, 'Select at least 1 product').max(50, 'Maximum 50 products per bulk request'),
  categoryId: objectIdSchema.optional(),
  forceArchiveWithStock: z.boolean().optional().default(false),
});

const categorySchema = z.object({
  categoryName: z.string({ required_error: 'Category name is required' }).trim().min(2).max(50),
  description: z.string().trim().max(250).optional().default(''),
  isActive: z.boolean().optional(),
});

const categoryUpdateSchema = categorySchema.partial();

const supplierSchema = z.object({
  supplierName: z.string({ required_error: 'Supplier name is required' }).trim().min(2).max(120),
  contactPerson: z.string({ required_error: 'Contact person is required' }).trim().min(2).max(100),
  phone: z.string({ required_error: 'Phone number is required' }).trim().min(5).max(30),
  email: emailSchema,
  address: z.string({ required_error: 'Supplier address is required' }).trim().min(3).max(300),
  city: z.string().trim().max(80).optional().default(''),
  state: z.string().trim().max(80).optional().default(''),
  pincode: z.string().trim().max(20).optional().default(''),
  gstNumber: z.string().trim().max(30).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional(),
});

const supplierUpdateSchema = supplierSchema.partial();

const businessProfileSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  businessLogo: z.string().trim().max(500).optional(),
  ownerName: z.string().trim().max(100).optional(),
  email: emailSchema.optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional(),
  gstNumber: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  country: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().max(20).optional(),
  currency: z.string().trim().max(10).optional(),
  currencySymbol: z.string().trim().max(5).optional(),
  timeZone: z.string().trim().max(60).optional(),
});

const invoiceSettingsSchema = z.object({
  invoicePrefix: z.string().trim().min(1).max(15).optional(),
  startingInvoiceNumber: z.coerce.number().int().min(1).optional(),
  purchasePrefix: z.string().trim().min(1).max(15).optional(),
  invoiceFooter: z.string().trim().max(300).optional(),
  showLogoOnInvoice: z.boolean().optional(),
});

const preferencesSchema = z.object({
  dateFormat: z.enum(['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY']).optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  language: z.string().trim().max(20).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
});

const securityPoliciesSchema = z.object({
  sessionTimeoutMinutes: z.coerce.number().int().min(5).max(10080).optional(),
  minPasswordLength: z.coerce.number().int().min(6).max(64).optional(),
  maxLoginAttempts: z.coerce.number().int().min(1).max(20).optional(),
});

module.exports = {
  productCreateSchema,
  productUpdateSchema,
  productBulkActionSchema,
  categorySchema,
  categoryUpdateSchema,
  supplierSchema,
  supplierUpdateSchema,
  businessProfileSchema,
  invoiceSettingsSchema,
  preferencesSchema,
  securityPoliciesSchema,
};
