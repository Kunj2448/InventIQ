const crypto = require('crypto');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const AppError = require('./appError');

function canonicalize(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = canonicalize(value[key]);
        return acc;
      }, {});
  }
  return value;
}

function hashPayload(payload) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonicalize(payload)))
    .digest('hex');
}

/**
 * Execute an operation idempotently when an Idempotency-Key is supplied.
 */
async function executeIdempotent({ userId, companyId = null, scope, idempotencyKey, payload, workFn }) {
  if (!idempotencyKey || !String(idempotencyKey).trim()) {
    const data = await workFn();
    return { replayed: false, statusCode: 201, data };
  }

  const key = String(idempotencyKey).trim().slice(0, 128);
  const requestHash = hashPayload(payload);
  const scopeKey = companyId ? `company:${String(companyId)}` : userId ? `user:${String(userId)}` : 'global';
  const lookupQuery = { user: userId, companyId: companyId || null, scopeKey, scope, key };

  try {
    await IdempotencyRecord.create({
      user: userId,
      companyId: companyId || null,
      scopeKey,
      scope,
      key,
      requestHash,
      status: 'in_progress',
    });
  } catch (err) {
    if (err.code === 11000) {
      const existing = await IdempotencyRecord.findOne(lookupQuery).lean();
      if (!existing) {
        throw new AppError('Duplicate request conflict. Please retry.', 409);
      }
      if (existing.requestHash !== requestHash) {
        throw new AppError(
          'Idempotency key was already used with a different request payload.',
          422
        );
      }
      if (existing.status === 'in_progress') {
        throw new AppError('A duplicate request with this idempotency key is already in progress.', 409);
      }
      return {
        replayed: true,
        statusCode: existing.statusCode || 201,
        body: existing.responseBody,
      };
    }
    throw err;
  }

  try {
    const data = await workFn(lookupQuery);
    return { replayed: false, statusCode: 201, data, recordKey: lookupQuery };
  } catch (err) {
    // Allow safe retry with the same key if the operation failed cleanly
    await IdempotencyRecord.deleteOne(lookupQuery).catch(() => {});
    throw err;
  }
}

async function completeIdempotencyRecord(recordKey, statusCode, responseBody, session = null) {
  if (!recordKey) return;
  const options = session ? { session } : undefined;
  await IdempotencyRecord.updateOne(
    recordKey,
    {
      $set: {
        status: 'completed',
        statusCode,
        responseBody,
      },
    },
    options
  );
}

module.exports = {
  hashPayload,
  executeIdempotent,
  completeIdempotencyRecord,
};
