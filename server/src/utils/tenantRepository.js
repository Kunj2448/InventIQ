const mongoose = require('mongoose');

class TenantIsolationError extends Error {
  constructor(message, statusCode = 403, code = 'TENANT_ISOLATION_VIOLATION') {
    super(message);
    this.name = 'TenantIsolationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function toObjectId(companyId) {
  if (!companyId) {
    throw new TenantIsolationError('companyId is required for tenant-scoped database access.', 400, 'MISSING_COMPANY_ID');
  }
  if (companyId instanceof mongoose.Types.ObjectId) {
    return companyId;
  }
  if (typeof companyId === 'string' && mongoose.Types.ObjectId.isValid(companyId)) {
    return new mongoose.Types.ObjectId(companyId);
  }
  if (typeof companyId === 'object' && companyId._id && mongoose.Types.ObjectId.isValid(companyId._id)) {
    return new mongoose.Types.ObjectId(companyId._id);
  }
  throw new TenantIsolationError('Invalid companyId provided for tenant-scoped database access.', 400, 'INVALID_COMPANY_ID');
}

function assertNoCompanyIdMutation(payload, expectedCompanyId) {
  if (!payload || typeof payload !== 'object') {
    return;
  }
  const expected = String(expectedCompanyId);

  if (payload.companyId !== undefined && String(payload.companyId) !== expected) {
    throw new TenantIsolationError(
      'Cross-tenant companyId override or mutation is forbidden.',
      403,
      'COMPANY_ID_MUTATION_FORBIDDEN'
    );
  }

  for (const op of ['$set', '$setOnInsert', '$unset']) {
    if (payload[op] && typeof payload[op] === 'object' && Object.prototype.hasOwnProperty.call(payload[op], 'companyId')) {
      if (op === '$unset' || String(payload[op].companyId) !== expected) {
        throw new TenantIsolationError(
          `Modifying companyId via ${op} is forbidden.`,
          403,
          'COMPANY_ID_MUTATION_FORBIDDEN'
        );
      }
    }
  }
}

function scopedFilter(companyId, filter = {}) {
  const oid = toObjectId(companyId);
  if (filter && filter.companyId !== undefined && String(filter.companyId) !== String(oid)) {
    throw new TenantIsolationError(
      'Cross-tenant query filter for another companyId is forbidden.',
      403,
      'CROSS_TENANT_QUERY_FORBIDDEN'
    );
  }
  return {
    ...(filter || {}),
    companyId: oid,
  };
}

function applyQueryOptions(query, options = {}) {
  if (options.session) query.session(options.session);
  if (options.select) query.select(options.select);
  if (options.sort) query.sort(options.sort);
  if (typeof options.skip === 'number') query.skip(options.skip);
  if (typeof options.limit === 'number') query.limit(options.limit);
  if (options.populate) query.populate(options.populate);
  if (options.lean) query.lean();
  return query;
}

function createTenantRepository(Model, companyId) {
  const oid = toObjectId(companyId);

  return {
    companyId: oid,

    find(filter = {}, options = {}) {
      const query = Model.find(scopedFilter(oid, filter));
      return applyQueryOptions(query, options);
    },

    findOne(filter = {}, options = {}) {
      const query = Model.findOne(scopedFilter(oid, filter));
      return applyQueryOptions(query, options);
    },

    findById(id, options = {}) {
      const query = Model.findOne(scopedFilter(oid, { _id: id }));
      return applyQueryOptions(query, options);
    },

    async create(payload, options = {}) {
      if (Array.isArray(payload)) {
        const docs = payload.map((item) => {
          assertNoCompanyIdMutation(item, oid);
          return { ...item, companyId: oid };
        });
        return Model.create(docs, options.session ? { session: options.session } : undefined);
      }
      assertNoCompanyIdMutation(payload, oid);
      const doc = { ...payload, companyId: oid };
      if (options.session) {
        const created = await Model.create([doc], { session: options.session });
        return created[0];
      }
      return Model.create(doc);
    },

    async updateOne(filter = {}, update = {}, options = {}) {
      assertNoCompanyIdMutation(update, oid);
      const updateOptions = { runValidators: true, ...options };
      return Model.updateOne(scopedFilter(oid, filter), update, updateOptions);
    },

    async findOneAndUpdate(filter = {}, update = {}, options = {}) {
      assertNoCompanyIdMutation(update, oid);
      const updateOptions = { returnDocument: 'after', runValidators: true, ...options };
      return Model.findOneAndUpdate(scopedFilter(oid, filter), update, updateOptions);
    },

    async archiveOrDelete(filter = {}, { mode = 'archive', archivedBy = null, session = null } = {}) {
      const scoped = scopedFilter(oid, filter);
      if (mode === 'delete') {
        return Model.deleteOne(scoped, session ? { session } : undefined);
      }
      const update = {
        $set: {
          status: 'archived',
          isActive: false,
          archivedAt: new Date(),
          ...(archivedBy ? { archivedBy } : {}),
        },
      };
      return Model.findOneAndUpdate(scoped, update, {
        returnDocument: 'after',
        runValidators: true,
        ...(session ? { session } : {}),
      });
    },

    countDocuments(filter = {}, options = {}) {
      const query = Model.countDocuments(scopedFilter(oid, filter));
      if (options.session) query.session(options.session);
      return query;
    },

    aggregate(pipeline = [], options = {}) {
      const matchStage = { $match: { companyId: oid } };
      const agg = Model.aggregate([matchStage, ...(pipeline || [])]);
      if (options.session) agg.session(options.session);
      return agg;
    },
  };
}

module.exports = {
  TenantIsolationError,
  toObjectId,
  assertNoCompanyIdMutation,
  scopedFilter,
  createTenantRepository,
};
