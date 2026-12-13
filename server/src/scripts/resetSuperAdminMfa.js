#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const dotenv = require('dotenv');
const { connectDB, disconnectDB, resolveAppEnv, resolveEffectiveDbName } = require('../config/db');
const { sanitizeUriForLog } = require('../migration/migrationSafety');
const User = require('../models/User');
const Session = require('../models/Session');
const PlatformAuditLog = require('../models/PlatformAuditLog');

dotenv.config();
if (!process.env.MONGODB_URI) {
  const serverEnv = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(serverEnv)) {
    dotenv.config({ path: serverEnv });
  }
}

function isProductionTarget(appEnv, dbName) {
  return appEnv === 'production' || ['inventiq', 'inventiq_v3'].includes(String(dbName || '').toLowerCase());
}

/**
 * Restricted offline Super Admin MFA recovery reset.
 * Preserves existing owner identity, revokes all active sessions, invalidates MFA secret & recovery codes,
 * and mandates fresh MFA re-enrollment on next login.
 */
async function resetSuperAdminMfa({ ownerEmail, reason = 'offline_owner_recovery', allowProduction = false }) {
  const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
  const mongoUri =
    appEnv === 'test'
      ? process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0'
      : process.env.MONGODB_URI;

  if (!mongoUri) throw new Error('MONGODB_URI is required.');
  const { dbName } = resolveEffectiveDbName({ uri: mongoUri, dbNameOverride: process.env.MONGODB_DB_NAME, appEnv });

  if (!allowProduction && isProductionTarget(appEnv, dbName)) {
    throw new Error('Production MFA reset requires explicit confirmation (--confirm-production).');
  }

  const normalizedEmail = String(ownerEmail || '').trim().toLowerCase();
  const owner = await User.findOne({ platformRole: 'super_admin', email: normalizedEmail });
  if (!owner) {
    throw new Error('Designated Super Admin account not found for the supplied email.');
  }

  const now = new Date();
  await User.updateOne(
    { _id: owner._id },
    {
      $set: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaPendingSecretEncrypted: null,
        mfaPendingExpiresAt: null,
        mfaRecoveryCodeHashes: [],
        mfaLastAcceptedStep: null,
        mfaFailedAttempts: 0,
        mfaLockUntil: null,
        mfaResetAt: now,
      },
    }
  );

  const revokeRes = await Session.updateMany(
    { user: owner._id, revokedAt: null },
    { $set: { revokedAt: now, revokedReason: 'super_admin_mfa_reset' } }
  );

  await PlatformAuditLog.create({
    actorUserId: owner._id,
    actorRole: 'system',
    action: 'SUPER_ADMIN_MFA_RESET',
    targetType: 'security',
    targetId: String(owner._id),
    status: 'success',
    metadata: {
      reason,
      revokedSessions: revokeRes.modifiedCount || 0,
      uriRedacted: sanitizeUriForLog(mongoUri),
    },
  });

  return {
    reset: true,
    ownerId: String(owner._id),
    revokedSessions: revokeRes.modifiedCount || 0,
  };
}

if (require.main === module) {
  (async () => {
    if (!process.stdin.isTTY) {
      throw new Error('resetSuperAdminMfa.js requires an interactive terminal (TTY).');
    }
    const hasProdConfirmFlag = process.argv.includes('--confirm-production');
    const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) throw new Error('MONGODB_URI is required.');
    const { dbName } = resolveEffectiveDbName({ uri: mongoUri, dbNameOverride: process.env.MONGODB_DB_NAME, appEnv });
    const isProdTarget = isProductionTarget(appEnv, dbName);

    if (isProdTarget && !hasProdConfirmFlag) {
      throw new Error('Production MFA reset requires the --confirm-production flag.');
    }

    console.log(`Target Environment: ${appEnv}`);
    console.log(`Target Database:    ${dbName} (${sanitizeUriForLog(mongoUri)})`);

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const ask = (q) => new Promise((r) => rl.question(q, r));

    const email = await ask('Designated Super Admin Email: ');
    if (isProdTarget) {
      const dbConfirm = await ask(`Type exact target database name (${dbName}) to confirm production MFA reset: `);
      if (String(dbConfirm).trim() !== dbName) {
        rl.close();
        console.log('Cancelled.');
        process.exit(0);
      }
    }
    const confirm = await ask('Type RESET_OWNER_MFA to revoke all sessions and reset MFA: ');
    rl.close();

    if (String(confirm).trim() !== 'RESET_OWNER_MFA') {
      console.log('Cancelled.');
      process.exit(0);
    }

    await connectDB();
    const res = await resetSuperAdminMfa({
      ownerEmail: email,
      allowProduction: isProdTarget && hasProdConfirmFlag,
    });
    console.log(`Owner MFA reset complete. Revoked sessions: ${res.revokedSessions}. Re-enrollment required on next login.`);
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error(`MFA reset failed: ${err.message}`);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}

module.exports = { isProductionTarget, resetSuperAdminMfa };
