const mongoose = require('mongoose');
const AppError = require('./appError');

/**
 * Execute a callback inside a MongoDB multi-document ACID transaction.
 * Never silently falls back to non-transactional writes on standalone instances.
 */
async function runInTransaction(workFn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(
      async () => {
        result = await workFn(session);
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      }
    );
    return result;
  } catch (error) {
    const msg = error?.message || '';
    if (
      msg.includes('Transaction numbers are only allowed on a replica set member') ||
      msg.includes('sessions are not supported')
    ) {
      throw new AppError(
        'Database transactions require a MongoDB replica set or Atlas cluster. Standalone non-transactional fallback is disabled for inventory integrity.',
        503
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  runInTransaction,
};
