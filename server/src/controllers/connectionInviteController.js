const { sendSuccess } = require('../utils/apiResponse');
const {
  ConnectionInviteError,
  getCompanyConnectionIdSummary,
  generateCompanyConnectionId,
  rotateCompanyConnectionId,
  revokeCompanyConnectionId,
  lookupCompanyByConnectionCode,
} = require('../services/connectionInviteService');

function setNoStore(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

function handleInviteError(res, err, next) {
  if (err instanceof ConnectionInviteError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      data: null,
    });
  }
  return next(err);
}

const getConnectionId = async (req, res, next) => {
  try {
    const summary = await getCompanyConnectionIdSummary({ companyId: req.authContext.companyId });
    return sendSuccess(res, 'Company Connection ID summary fetched successfully', summary);
  } catch (err) {
    return handleInviteError(res, err, next);
  }
};

const generateConnectionId = async (req, res, next) => {
  try {
    setNoStore(res);
    const result = await generateCompanyConnectionId({
      companyId: req.authContext.companyId,
      actorUser: req.user,
      expiresInDays: req.body?.expiresInDays ?? null,
    });
    return sendSuccess(
      res,
      'Company Connection ID generated. Copy and store it securely; it is shown only once.',
      result,
      201
    );
  } catch (err) {
    return handleInviteError(res, err, next);
  }
};

const rotateConnectionId = async (req, res, next) => {
  try {
    setNoStore(res);
    const result = await rotateCompanyConnectionId({
      companyId: req.authContext.companyId,
      actorUser: req.user,
      expiresInDays: req.body?.expiresInDays ?? null,
    });
    return sendSuccess(
      res,
      'Company Connection ID rotated. Previous code is now invalid.',
      result,
      200
    );
  } catch (err) {
    return handleInviteError(res, err, next);
  }
};

const revokeConnectionId = async (req, res, next) => {
  try {
    const result = await revokeCompanyConnectionId({
      companyId: req.authContext.companyId,
      actorUser: req.user,
    });
    return sendSuccess(res, 'Company Connection ID revoked.', result, 200);
  } catch (err) {
    return handleInviteError(res, err, next);
  }
};

const lookupConnectionId = async (req, res, next) => {
  try {
    setNoStore(res);
    const result = await lookupCompanyByConnectionCode({
      rawCode: req.body.connectionCode,
      actorUser: req.user,
      req,
    });
    return sendSuccess(res, 'Company found. Review details before requesting access.', result, 200);
  } catch (err) {
    return handleInviteError(res, err, next);
  }
};

module.exports = {
  getConnectionId,
  generateConnectionId,
  rotateConnectionId,
  revokeConnectionId,
  lookupConnectionId,
};
