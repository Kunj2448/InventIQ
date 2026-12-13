const { sendSuccess, sendError } = require('../utils/apiResponse');
const {
  MembershipError,
  listCompanyMembers,
  getCompanyMemberById,
  updateMemberProfile,
  updateMemberPermissions,
  suspendMember,
  reactivateMember,
  removeMember,
  getMemberHistory,
  getStaffMembershipForUser,
  leaveCompanyAsStaff,
} = require('../services/membershipService');

function handleMembershipError(res, next, err) {
  if (err instanceof MembershipError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      data: null,
    });
  }
  return next(err);
}

const listMembers = async (req, res, next) => {
  try {
    const result = await listCompanyMembers(req.authContext.companyId, req.validatedQuery || req.query);
    return sendSuccess(res, 'Company employees retrieved.', result);
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const getMember = async (req, res, next) => {
  try {
    const result = await getCompanyMemberById(req.authContext.companyId, req.params.membershipId);
    return sendSuccess(res, 'Employee details retrieved.', result);
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const patchMemberProfile = async (req, res, next) => {
  try {
    const member = await updateMemberProfile({
      companyId: req.authContext.companyId,
      membershipId: req.params.membershipId,
      actorUser: req.user,
      designation: req.body.designation,
      department: req.body.department,
    });
    return sendSuccess(res, 'Employee designation updated.', { member });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const putMemberPermissions = async (req, res, next) => {
  try {
    const member = await updateMemberPermissions({
      companyId: req.authContext.companyId,
      membershipId: req.params.membershipId,
      actorUser: req.user,
      permissions: req.body.permissions,
    });
    return sendSuccess(res, 'Employee permissions updated.', { member });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const postSuspendMember = async (req, res, next) => {
  try {
    const member = await suspendMember({
      companyId: req.authContext.companyId,
      membershipId: req.params.membershipId,
      actorUser: req.user,
      reason: req.body.reason,
    });
    return sendSuccess(res, 'Employee membership suspended.', { member });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const postReactivateMember = async (req, res, next) => {
  try {
    const member = await reactivateMember({
      companyId: req.authContext.companyId,
      membershipId: req.params.membershipId,
      actorUser: req.user,
      reason: req.body.reason,
    });
    return sendSuccess(res, 'Employee membership reactivated.', { member });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const postRemoveMember = async (req, res, next) => {
  try {
    const member = await removeMember({
      companyId: req.authContext.companyId,
      membershipId: req.params.membershipId,
      actorUser: req.user,
      reason: req.body.reason,
    });
    return sendSuccess(res, 'Employee membership removed.', { member });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const getHistory = async (req, res, next) => {
  try {
    const history = await getMemberHistory(req.authContext.companyId, req.params.membershipId);
    return sendSuccess(res, 'Membership history retrieved.', { history });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const getMyMembership = async (req, res, next) => {
  try {
    const membership = await getStaffMembershipForUser(req.user._id);
    return sendSuccess(res, 'Staff membership retrieved.', { membership });
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

const postLeaveCompany = async (req, res, next) => {
  try {
    if (req.authContext.platformRole === 'super_admin') {
      return sendError(res, 'Super Admin cannot leave a company.', 403);
    }
    const result = await leaveCompanyAsStaff({
      userId: req.user._id,
      currentPassword: req.body.currentPassword,
      reason: req.body.reason,
    });
    return sendSuccess(res, 'You have left the company workspace.', result);
  } catch (err) {
    return handleMembershipError(res, next, err);
  }
};

module.exports = {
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
};
