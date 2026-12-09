const express = require('express');
const {
  listMembers,
  getMember,
  patchMemberProfile,
  putMemberPermissions,
  postSuspendMember,
  postReactivateMember,
  postRemoveMember,
  getHistory,
  getMyMembership,
  postLeaveCompany,
} = require('../controllers/membershipController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireTenantContext,
  requireCompanyAdmin,
} = require('../middleware/authMiddleware');
const {
  validateBody,
  validateQuery,
  validateObjectIdParam,
} = require('../middleware/validateMiddleware');
const {
  listMembersQuerySchema,
  updateMemberProfileSchema,
  updateMemberPermissionsSchema,
  suspendMemberSchema,
  reactivateMemberSchema,
  removeMemberSchema,
  leaveCompanySchema,
} = require('../validators/membershipValidators');

const companyMemberRouter = express.Router();
companyMemberRouter.use(requireTenantContext, requireCompanyAdmin);

companyMemberRouter.get('/', validateQuery(listMembersQuerySchema), listMembers);
companyMemberRouter.get('/:membershipId', validateObjectIdParam('membershipId'), getMember);
companyMemberRouter.patch(
  '/:membershipId/profile',
  validateObjectIdParam('membershipId'),
  validateBody(updateMemberProfileSchema),
  patchMemberProfile
);
companyMemberRouter.put(
  '/:membershipId/permissions',
  validateObjectIdParam('membershipId'),
  validateBody(updateMemberPermissionsSchema),
  putMemberPermissions
);
companyMemberRouter.post(
  '/:membershipId/suspend',
  validateObjectIdParam('membershipId'),
  validateBody(suspendMemberSchema),
  postSuspendMember
);
companyMemberRouter.post(
  '/:membershipId/reactivate',
  validateObjectIdParam('membershipId'),
  validateBody(reactivateMemberSchema),
  postReactivateMember
);
companyMemberRouter.post(
  '/:membershipId/remove',
  validateObjectIdParam('membershipId'),
  validateBody(removeMemberSchema),
  postRemoveMember
);
companyMemberRouter.get('/:membershipId/history', validateObjectIdParam('membershipId'), getHistory);

const staffMembershipRouter = express.Router();
staffMembershipRouter.use(requireAuthentication, requireActiveAccount, requireVerifiedEmail);
staffMembershipRouter.get('/', getMyMembership);
staffMembershipRouter.post('/leave', validateBody(leaveCompanySchema), postLeaveCompany);

module.exports = {
  companyMemberRouter,
  staffMembershipRouter,
};
