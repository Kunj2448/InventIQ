const { z } = require('zod');

const objectIdSchema = z
  .string({ required_error: 'ID is required' })
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const saleItemInputSchema = z.object({
  product: objectIdSchema,
  quantity: z
    .number({ required_error: 'Quantity is required', invalid_type_error: 'Quantity must be a number' })
    .finite('Quantity must be finite')
    .positive('Quantity must be greater than 0'),
  sellingPrice: z
    .number({ invalid_type_error: 'Selling price must be a number' })
    .finite('Selling price must be finite')
    .min(0, 'Selling price cannot be negative')
    .optional(),
});

const createSaleSchema = z.object({
  items: z
    .array(saleItemInputSchema, { required_error: 'Sale items are required' })
    .min(1, 'Sale must contain at least one item')
    .max(200, 'Too many line items in a single sale'),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'bank_transfer', 'other']).optional().default('cash'),
  paymentStatus: z.enum(['paid', 'pending', 'partial']).optional().default('paid'),
  paidAmount: z.number().finite().min(0).optional(),
  cashTendered: z.number().finite().min(0).optional(),
  saleDate: z.coerce.date().optional(),
  customerName: z.string().trim().max(120).optional().default(''),
  customerPhone: z.string().trim().max(30).optional().default(''),
  discountAmount: z.number().finite().min(0).optional().default(0),
  taxAmount: z.number().finite().min(0).optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(128).optional(),
});

const updateSaleSchema = z.object({
  items: z.array(saleItemInputSchema).min(1).max(200).optional(),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'bank_transfer', 'other']).optional(),
  paymentStatus: z.enum(['paid', 'pending', 'partial']).optional(),
  paidAmount: z.number().finite().min(0).optional(),
  saleDate: z.coerce.date().optional(),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(30).optional(),
  discountAmount: z.number().finite().min(0).optional(),
  taxAmount: z.number().finite().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

const cancelSaleSchema = z.object({
  reason: z.string().trim().min(2, 'Cancellation reason is required').max(300).optional().default('Sale cancelled by administrator'),
});

const recordSalePaymentSchema = z.object({
  amount: z.number({ required_error: 'Payment amount is required' }).finite().positive('Payment amount must be greater than 0'),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'bank_transfer', 'other']).optional().default('cash'),
  cashTendered: z.number().finite().min(0).optional(),
  note: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  createSaleSchema,
  updateSaleSchema,
  cancelSaleSchema,
  recordSalePaymentSchema,
};
