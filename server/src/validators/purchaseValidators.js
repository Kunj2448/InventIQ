const { z } = require('zod');

const objectIdSchema = z
  .string({ required_error: 'ID is required' })
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const purchaseItemInputSchema = z.object({
  product: objectIdSchema,
  quantity: z
    .number({ required_error: 'Quantity is required', invalid_type_error: 'Quantity must be a number' })
    .finite('Quantity must be finite')
    .positive('Quantity must be greater than 0'),
  purchasePrice: z
    .number({ required_error: 'Purchase price is required', invalid_type_error: 'Purchase price must be a number' })
    .finite('Purchase price must be finite')
    .min(0, 'Purchase price cannot be negative'),
});

const createPurchaseSchema = z.object({
  supplier: objectIdSchema,
  supplierInvoiceNumber: z.string().trim().max(80).optional().default(''),
  items: z
    .array(purchaseItemInputSchema, { required_error: 'Purchase items are required' })
    .min(1, 'Purchase must contain at least one item')
    .max(200, 'Too many line items in a single purchase'),
  discountAmount: z.number().finite().min(0).optional().default(0),
  taxAmount: z.number().finite().min(0).optional().default(0),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'bank_transfer', 'other']).optional().default('bank_transfer'),
  paymentStatus: z.enum(['paid', 'pending', 'partial']).optional().default('paid'),
  paidAmount: z.number().finite().min(0).optional(),
  purchaseDate: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(128).optional(),
});

const updatePurchaseSchema = z.object({
  supplier: objectIdSchema.optional(),
  supplierInvoiceNumber: z.string().trim().max(80).optional(),
  items: z.array(purchaseItemInputSchema).min(1).max(200).optional(),
  discountAmount: z.number().finite().min(0).optional(),
  taxAmount: z.number().finite().min(0).optional(),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'bank_transfer', 'other']).optional(),
  paymentStatus: z.enum(['paid', 'pending', 'partial']).optional(),
  paidAmount: z.number().finite().min(0).optional(),
  purchaseDate: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional(),
});

const cancelPurchaseSchema = z.object({
  reason: z.string().trim().max(300).optional().default('Purchase cancelled by administrator'),
});

const recordPurchasePaymentSchema = z.object({
  amount: z.number({ required_error: 'Payment amount is required' }).finite().positive('Payment amount must be greater than 0'),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'bank_transfer', 'other']).optional().default('bank_transfer'),
  note: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  createPurchaseSchema,
  updatePurchaseSchema,
  cancelPurchaseSchema,
  recordPurchasePaymentSchema,
};
