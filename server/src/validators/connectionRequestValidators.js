const { z } = require('zod');

const submitConnectionRequestSchema = z
  .object({
    connectionCode: z
      .string()
      .trim()
      .min(6, 'Please enter a valid Company Connection ID.')
      .max(64, 'Company Connection ID is too long.'),
    message: z
      .string()
      .trim()
      .max(300, 'Message cannot exceed 300 characters.')
      .optional()
      .default(''),
  })
  .strict();

const rejectConnectionRequestSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(300, 'Rejection reason cannot exceed 300 characters.')
      .optional()
      .default(''),
  })
  .strict()
  .optional()
  .default({});

const approveConnectionRequestSchema = z.object({}).strict().optional().default({});

const listCompanyRequestsQuerySchema = z.object({
  status: z
    .enum(['pending', 'approved', 'rejected', 'cancelled', 'expired', 'all'])
    .optional()
    .default('pending'),
  search: z.string().trim().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  submitConnectionRequestSchema,
  rejectConnectionRequestSchema,
  approveConnectionRequestSchema,
  listCompanyRequestsQuerySchema,
};
