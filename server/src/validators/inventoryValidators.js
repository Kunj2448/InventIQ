const { z } = require('zod');

const manualAdjustmentSchema = z.object({
  quantityChange: z
    .number({ required_error: 'Quantity change is required', invalid_type_error: 'Quantity change must be a number' })
    .finite('Quantity change must be finite')
    .refine((val) => val !== 0, 'Quantity change cannot be zero'),
  reason: z
    .string({ required_error: 'Reason is required' })
    .trim()
    .min(3, 'Reason must be at least 3 characters long')
    .max(300, 'Reason cannot exceed 300 characters'),
});

module.exports = {
  manualAdjustmentSchema,
};
