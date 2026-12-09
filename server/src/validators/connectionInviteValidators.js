const { z } = require('zod');

const generateOrRotateConnectionIdSchema = z
  .object({
    expiresInDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
  })
  .strict()
  .optional()
  .default({});

const lookupConnectionIdSchema = z
  .object({
    connectionCode: z
      .string()
      .trim()
      .min(6, 'Please enter a valid Company Connection ID.')
      .max(64, 'Company Connection ID is too long.'),
  })
  .strict();

module.exports = {
  generateOrRotateConnectionIdSchema,
  lookupConnectionIdSchema,
};
