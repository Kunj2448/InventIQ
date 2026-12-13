const { sendSuccess } = require('../utils/apiResponse');
const {
  ConnectionRequestError,
  submitConnectionRequest,
  listStaffConnectionRequests,
  getStaffConnectionRequest,
  cancelStaffConnectionRequest,
  listCompanyConnectionRequests,
  getCompanyConnectionRequest,
  approveCompanyConnectionRequest,
  rejectCompanyConnectionRequest,
} = require('../services/connectionRequestService');

function handleRequestError(res, err, next) {
  if (err instanceof ConnectionRequestError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      data: null,
    });
  }
  return next(err);
}

const submitRequest = async (req, res, next) => {
  try {
    const idempotencyKey = String(req.headers['idempotency-key'] || '').trim().slice(0, 128);
    const result = await submitConnectionRequest({
      rawCode: req.body.connectionCode,
      message: req.body.message || '',
      actorUser: req.user,
      idempotencyKey,
      req,
    });
    return sendSuccess(
      res,
      'Connection request submitted. Waiting for Company Admin approval.',
      result,
      201
    );
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const listMyRequests = async (req, res, next) => {
  try {
    const result = await listStaffConnectionRequests({ actorUser: req.user });
    return sendSuccess(res, 'Connection requests fetched successfully', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const getMyRequest = async (req, res, next) => {
  try {
    const result = await getStaffConnectionRequest({
      requestId: req.params.requestId,
      actorUser: req.user,
    });
    return sendSuccess(res, 'Connection request fetched successfully', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const cancelMyRequest = async (req, res, next) => {
  try {
    const result = await cancelStaffConnectionRequest({
      requestId: req.params.requestId,
      actorUser: req.user,
    });
    return sendSuccess(res, 'Connection request cancelled.', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const listCompanyRequests = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const result = await listCompanyConnectionRequests({
      companyId: req.authContext.companyId,
      status: query.status,
      search: query.search,
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 10,
    });
    return sendSuccess(res, 'Company connection requests fetched successfully', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const getCompanyRequest = async (req, res, next) => {
  try {
    const result = await getCompanyConnectionRequest({
      companyId: req.authContext.companyId,
      requestId: req.params.requestId,
    });
    return sendSuccess(res, 'Company connection request fetched successfully', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const approveCompanyRequest = async (req, res, next) => {
  try {
    const result = await approveCompanyConnectionRequest({
      companyId: req.authContext.companyId,
      requestId: req.params.requestId,
      adminUser: req.user,
    });
    return sendSuccess(res, 'Staff connection request approved.', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

const rejectCompanyRequest = async (req, res, next) => {
  try {
    const result = await rejectCompanyConnectionRequest({
      companyId: req.authContext.companyId,
      requestId: req.params.requestId,
      adminUser: req.user,
      reason: req.body?.reason || '',
    });
    return sendSuccess(res, 'Staff connection request rejected.', result);
  } catch (err) {
    return handleRequestError(res, err, next);
  }
};

module.exports = {
  submitRequest,
  listMyRequests,
  getMyRequest,
  cancelMyRequest,
  listCompanyRequests,
  getCompanyRequest,
  approveCompanyRequest,
  rejectCompanyRequest,
};
