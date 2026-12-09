const { z } = require('zod');

const listMembersQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    status: z.enum(['all', 'active', 'suspended', 'revoked']).optional().default('all'),
    designation: z.string().trim().max(80).optional(),
    sortBy: z.enum(['joinedAt', 'fullName', 'employeeId', 'status']).optional().default('joinedAt'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
    page: z.coerce.number().int().min(1).max(500).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  })
  .strict();

const updateMemberProfileSchema = z
  .object({
    designation: z.string().trim().max(80, 'Designation cannot exceed 80 characters').optional().default(''),
    department: z.string().trim().max(80, 'Department cannot exceed 80 characters').optional().default(''),
  })
  .strict();

const updateMemberPermissionsSchema = z
  .object({
    permissions: z.array(z.string().trim().min(1)).max(40),
    preset: z.string().trim().max(40).optional(),
  })
  .strict();

const suspendMemberSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, 'Please provide a clear suspension reason (at least 3 characters).')
      .max(300, 'Suspension reason cannot exceed 300 characters.'),
  })
  .strict();

const reactivateMemberSchema = z
  .object({
    reason: z.string().trim().max(300).optional().default(''),
  })
  .strict();

const removeMemberSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, 'Please provide a clear removal reason (at least 3 characters).')
      .max(300, 'Removal reason cannot exceed 300 characters.'),
  })
  .strict();

const leaveCompanySchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required to confirm leaving the company.'),
    reason: z.string().trim().max(300).optional().default(''),
  })
  .strict();

module.exports = {
  listMembersQuerySchema,
  updateMemberProfileSchema,
  updateMemberPermissionsSchema,
  suspendMemberSchema,
  reactivateMemberSchema,
  removeMemberSchema,
  leaveCompanySchema,
};
