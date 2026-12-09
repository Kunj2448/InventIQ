const mongoose = require('mongoose');

class TenantIsolationError extends Error {
  constructor(message, statusCode = 403, code = 'TENANT_ISOLATION_VIOLATION') {
    super(message);
    this.name = 'TenantIsolationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const FORBIDDEN_FILTER_OPERATORS = new Set(['$where', '$function', '$accumulator']);
const FORBIDDEN_AGGREGATION_STAGES = new Set(['$out', '$merge', '$unionWith', '$graphLookup']);
const SENSITIVE_POPULATE_FIELDS = new Set([
  'password',
  'passwordHash',
  'mfaSecretEncrypted',
  'mfaRecoveryCodeHashes',
  'mfaEnrollmentTokenHash',
  'mfaEnrollmentTokenExpiresAt',
  'refreshTokenHash',
  'previousRefreshTokenHash',
  'codeHash',
  'tokenHash',
]);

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

function assertSafeFilter(filter, expectedCompanyId) {
  if (!filter || typeof filter !== 'object') {
    return;
  }
  if (Array.isArray(filter)) {
    for (const item of filter) {
      assertSafeFilter(item, expectedCompanyId);
    }
    return;
  }

  const expected = String(expectedCompanyId);
  for (const [key, value] of Object.entries(filter)) {
    if (FORBIDDEN_FILTER_OPERATORS.has(key)) {
      throw new TenantIsolationError(`Unsafe query operator '${key}' is forbidden.`, 403, 'UNSAFE_QUERY_OPERATOR');
    }
    if (key === 'companyId') {
      if (value && typeof value === 'object' && !(value instanceof mongoose.Types.ObjectId)) {
        throw new TenantIsolationError(
          'Operator queries on companyId inside tenant filters are forbidden.',
          403,
          'CROSS_TENANT_QUERY_FORBIDDEN'
        );
      }
      if (value !== undefined && String(value) !== expected) {
        throw new TenantIsolationError(
          'Cross-tenant query filter for another companyId is forbidden.',
          403,
          'CROSS_TENANT_QUERY_FORBIDDEN'
        );
      }
    }
    if (key === '$and' || key === '$or' || key === '$nor') {
      if (Array.isArray(value)) {
        for (const branch of value) {
          assertSafeFilter(branch, expectedCompanyId);
        }
      }
    } else if (value && typeof value === 'object' && !(value instanceof mongoose.Types.ObjectId) && !(value instanceof Date) && !(value instanceof RegExp)) {
      assertSafeFilter(value, expectedCompanyId);
    }
  }
}

function assertNoCompanyIdMutation(payload, expectedCompanyId) {
  if (!payload || typeof payload !== 'object') {
    return;
  }
  if (Array.isArray(payload)) {
    throw new TenantIsolationError(
      'Aggregation-pipeline updates are forbidden on tenant repositories.',
      403,
      'UNSAFE_UPDATE_PIPELINE'
    );
  }

  const expected = String(expectedCompanyId);

  if (payload.companyId !== undefined && String(payload.companyId) !== expected) {
    throw new TenantIsolationError(
      'Cross-tenant companyId override or mutation is forbidden.',
      403,
      'COMPANY_ID_MUTATION_FORBIDDEN'
    );
  }

  const updateOperators = [
    '$set',
    '$setOnInsert',
    '$unset',
    '$rename',
    '$inc',
    '$mul',
    '$min',
    '$max',
    '$currentDate',
  ];

  for (const op of updateOperators) {
    if (payload[op] && typeof payload[op] === 'object') {
      if (op === '$rename') {
        for (const [fromField, toField] of Object.entries(payload[op])) {
          if (fromField === 'companyId' || toField === 'companyId') {
            throw new TenantIsolationError(
              'Renaming companyId via $rename is forbidden.',
              403,
              'COMPANY_ID_MUTATION_FORBIDDEN'
            );
          }
        }
      } else if (Object.prototype.hasOwnProperty.call(payload[op], 'companyId')) {
        if (op === '$unset' || op !== '$setOnInsert' || String(payload[op].companyId) !== expected) {
          if (op === '$set' && String(payload[op].companyId) === expected) {
            continue;
          }
          throw new TenantIsolationError(
            `Modifying companyId via ${op} is forbidden.`,
            403,
            'COMPANY_ID_MUTATION_FORBIDDEN'
          );
        }
      }
    }
  }
}

function scopedFilter(companyId, filter = {}) {
  const oid = toObjectId(companyId);
  assertSafeFilter(filter, oid);
  return {
    ...(filter || {}),
    companyId: oid,
  };
}

function sanitizePopulateItem(pop, oid) {
  if (!pop) return pop;
  if (typeof pop === 'string') {
    throw new TenantIsolationError(
      'String populate without explicit safe field projection is forbidden on tenant repositories.',
      403,
      'UNSAFE_POPULATE'
    );
  }
  if (typeof pop !== 'object') {
    throw new TenantIsolationError('Invalid populate specification.', 400, 'INVALID_POPULATE');
  }

  const selectStr = typeof pop.select === 'string' ? pop.select.trim() : '';
  if (!selectStr) {
    throw new TenantIsolationError(
      'Populate on tenant repositories requires an explicit safe select projection.',
      403,
      'UNSAFE_POPULATE'
    );
  }
  const requestedTokens = selectStr.split(/\s+/).map((t) => t.replace(/^[+-]/, ''));
  for (const token of requestedTokens) {
    if (SENSITIVE_POPULATE_FIELDS.has(token)) {
      throw new TenantIsolationError(
        `Populate selecting sensitive field '${token}' is forbidden.`,
        403,
        'SENSITIVE_FIELD_POPULATE_FORBIDDEN'
      );
    }
  }

  const isGlobalRef = pop.path === 'userId' || pop.path === 'createdBy' || pop.path === 'reviewedBy' || pop.path === 'requesterUserId' || pop.path === 'user';
  const nextPop = { ...pop };
  if (!isGlobalRef) {
    nextPop.match = scopedFilter(oid, pop.match || {});
  }
  if (pop.populate) {
    nextPop.populate = Array.isArray(pop.populate)
      ? pop.populate.map((nested) => sanitizePopulateItem(nested, oid))
      : sanitizePopulateItem(pop.populate, oid);
  }
  return nextPop;
}

function validateSafePipeline(pipeline, oid) {
  if (!Array.isArray(pipeline)) {
    throw new TenantIsolationError('Aggregation pipeline must be an array.', 400, 'INVALID_PIPELINE');
  }

  for (const stage of pipeline) {
    if (!stage || typeof stage !== 'object' || Array.isArray(stage)) {
      throw new TenantIsolationError('Invalid aggregation stage.', 400, 'INVALID_PIPELINE');
    }
    const keys = Object.keys(stage);
    for (const stageName of keys) {
      if (FORBIDDEN_AGGREGATION_STAGES.has(stageName)) {
        throw new TenantIsolationError(
          `Aggregation stage '${stageName}' is forbidden on tenant repositories.`,
          403,
          'UNSAFE_AGGREGATION_STAGE'
        );
      }

      if (stageName === '$lookup') {
        const spec = stage.$lookup;
        if (!spec || typeof spec !== 'object') {
          throw new TenantIsolationError('Invalid $lookup specification.', 400, 'UNSAFE_AGGREGATION_STAGE');
        }
        const fromCollection = String(spec.from || '').toLowerCase();
        if (fromCollection !== 'users') {
          if (!Array.isArray(spec.pipeline)) {
            throw new TenantIsolationError(
              '$lookup on tenant collections must use a scoped subpipeline matching companyId.',
              403,
              'UNSAFE_AGGREGATION_STAGE'
            );
          }
          const firstStage = spec.pipeline[0];
          const firstMatchCompany = firstStage?.$match?.companyId;
          if (!firstMatchCompany || String(firstMatchCompany) !== String(oid)) {
            throw new TenantIsolationError(
              '$lookup subpipeline must start with $match on the trusted companyId.',
              403,
              'UNSAFE_AGGREGATION_STAGE'
            );
          }
          validateSafePipeline(spec.pipeline, oid);
        } else {
          if (!Array.isArray(spec.pipeline)) {
            throw new TenantIsolationError(
              '$lookup on users must use an explicit projected subpipeline excluding credentials.',
              403,
              'UNSAFE_AGGREGATION_STAGE'
            );
          }
          const hasSafeProject = spec.pipeline.some((s) => s.$project && typeof s.$project === 'object');
          if (!hasSafeProject) {
            throw new TenantIsolationError(
              '$lookup on users requires an explicit $project stage.',
              403,
              'UNSAFE_AGGREGATION_STAGE'
            );
          }
          validateSafePipeline(spec.pipeline, oid);
        }
      }

      if (stageName === '$facet') {
        const facets = stage.$facet;
        if (!facets || typeof facets !== 'object') {
          throw new TenantIsolationError('Invalid $facet specification.', 400, 'UNSAFE_AGGREGATION_STAGE');
        }
        for (const subPipeline of Object.values(facets)) {
          validateSafePipeline(subPipeline, oid);
        }
      }
    }
  }
}

function applyQueryOptions(query, options = {}, oid = null) {
  if (options.session) query.session(options.session);
  if (options.select) query.select(options.select);
  if (options.sort) query.sort(options.sort);
  if (typeof options.skip === 'number') query.skip(options.skip);
  if (typeof options.limit === 'number') query.limit(options.limit);
  if (options.populate) {
    const safePop = Array.isArray(options.populate)
      ? options.populate.map((p) => sanitizePopulateItem(p, oid))
      : sanitizePopulateItem(options.populate, oid);
    query.populate(safePop);
  }
  if (options.lean) query.lean();
  return query;
}

function createTenantRepository(Model, companyId) {
  const oid = toObjectId(companyId);

  return {
    companyId: oid,

    find(filter = {}, options = {}) {
      const query = Model.find(scopedFilter(oid, filter));
      return applyQueryOptions(query, options, oid);
    },

    findOne(filter = {}, options = {}) {
      const query = Model.findOne(scopedFilter(oid, filter));
      return applyQueryOptions(query, options, oid);
    },

    findById(id, options = {}) {
      const query = Model.findOne(scopedFilter(oid, { _id: id }));
      return applyQueryOptions(query, options, oid);
    },

    exists(filter = {}, options = {}) {
      const query = Model.exists(scopedFilter(oid, filter));
      if (options.session) query.session(options.session);
      return query;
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

    async insertMany(payload = [], options = {}) {
      if (!Array.isArray(payload) || payload.length === 0) {
        throw new TenantIsolationError('insertMany requires a non-empty array of documents.', 400, 'INVALID_BULK_PAYLOAD');
      }
      const docs = payload.map((item) => {
        assertNoCompanyIdMutation(item, oid);
        return { ...item, companyId: oid };
      });
      return Model.insertMany(docs, options.session ? { session: options.session } : undefined);
    },

    async updateOne(filter = {}, update = {}, options = {}) {
      assertNoCompanyIdMutation(update, oid);
      const updateOptions = { runValidators: true, ...options };
      return Model.updateOne(scopedFilter(oid, filter), update, updateOptions);
    },

    async updateMany(filter = {}, update = {}, options = {}) {
      assertNoCompanyIdMutation(update, oid);
      const updateOptions = { runValidators: true, ...options };
      return Model.updateMany(scopedFilter(oid, filter), update, updateOptions);
    },

    async findOneAndUpdate(filter = {}, update = {}, options = {}) {
      assertNoCompanyIdMutation(update, oid);
      const updateOptions = { returnDocument: 'after', runValidators: true, ...options };
      return Model.findOneAndUpdate(scopedFilter(oid, filter), update, updateOptions);
    },

    async replaceOne() {
      throw new TenantIsolationError(
        'replaceOne is disabled on tenant repositories; use updateOne or findOneAndUpdate.',
        403,
        'UNSUPPORTED_TENANT_OPERATION'
      );
    },

    async deleteOne(filter = {}, options = {}) {
      return Model.deleteOne(scopedFilter(oid, filter), options.session ? { session: options.session } : undefined);
    },

    async deleteMany(filter = {}, options = {}) {
      return Model.deleteMany(scopedFilter(oid, filter), options.session ? { session: options.session } : undefined);
    },

    async bulkWrite(operations = [], options = {}) {
      if (!Array.isArray(operations) || operations.length === 0) {
        throw new TenantIsolationError('bulkWrite requires a non-empty operations array.', 400, 'INVALID_BULK_PAYLOAD');
      }

      const safeOps = operations.map((op) => {
        if (!op || typeof op !== 'object') {
          throw new TenantIsolationError('Invalid bulkWrite operation.', 400, 'INVALID_BULK_OPERATION');
        }
        if (op.replaceOne) {
          throw new TenantIsolationError(
            'replaceOne inside bulkWrite is forbidden on tenant repositories.',
            403,
            'UNSUPPORTED_TENANT_OPERATION'
          );
        }
        if (op.insertOne && op.insertOne.document) {
          assertNoCompanyIdMutation(op.insertOne.document, oid);
          return {
            insertOne: {
              document: { ...op.insertOne.document, companyId: oid },
            },
          };
        }
        if (op.updateOne) {
          assertNoCompanyIdMutation(op.updateOne.update, oid);
          return {
            updateOne: {
              ...op.updateOne,
              filter: scopedFilter(oid, op.updateOne.filter || {}),
            },
          };
        }
        if (op.updateMany) {
          assertNoCompanyIdMutation(op.updateMany.update, oid);
          return {
            updateMany: {
              ...op.updateMany,
              filter: scopedFilter(oid, op.updateMany.filter || {}),
            },
          };
        }
        if (op.deleteOne) {
          return {
            deleteOne: {
              filter: scopedFilter(oid, op.deleteOne.filter || {}),
            },
          };
        }
        if (op.deleteMany) {
          return {
            deleteMany: {
              filter: scopedFilter(oid, op.deleteMany.filter || {}),
            },
          };
        }
        throw new TenantIsolationError('Unsupported bulkWrite operation on tenant repository.', 403, 'UNSUPPORTED_TENANT_OPERATION');
      });

      return Model.bulkWrite(safeOps, options.session ? { session: options.session } : undefined);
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
      validateSafePipeline(pipeline || [], oid);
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
  assertSafeFilter,
  assertNoCompanyIdMutation,
  scopedFilter,
  validateSafePipeline,
  createTenantRepository,
};
