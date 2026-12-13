#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const dotenv = require('dotenv');
const { connectDB, disconnectDB, resolveAppEnv, resolveEffectiveDbName } = require('../config/db');
const { sanitizeUriForLog } = require('../migration/migrationSafety');
const User = require('../models/User');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const { validateCompanyAdminPassword } = require('../utils/passwordPolicy');

dotenv.config();
if (!process.env.MONGODB_URI) {
  const serverEnv = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(serverEnv)) {
    dotenv.config({ path: serverEnv });
  }
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function isProductionTarget(appEnv, dbName) {
  return appEnv === 'production' || ['inventiq', 'inventiq_v3'].includes(String(dbName || '').toLowerCase());
}

function validateSuperAdminPassword(password) {
  const result = validateCompanyAdminPassword(password);
  if (!result.valid) {
    throw new Error(result.message);
  }
}

function rejectCliPasswordFlags(argv = process.argv.slice(2)) {
  for (const arg of argv) {
    const lower = String(arg).toLowerCase();
    if (
      lower.startsWith('--password') ||
      lower === '-p' ||
      lower.startsWith('-p=')
    ) {
      throw new Error('Passwords cannot be passed via command-line arguments.');
    }
  }
}

function promptQuestion(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptMaskedPassword(query) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(query);

    const wasRaw = stdin.isRaw;
    if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
      stdin.setRawMode(true);
    }
    stdin.resume();

    let value = '';
    const onData = (chunk) => {
      const str = chunk.toString('utf8');
      for (const ch of str) {
        if (ch === '\r' || ch === '\n') {
          if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
            stdin.setRawMode(Boolean(wasRaw));
          }
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        } else if (ch === '\u0003') {
          if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
            stdin.setRawMode(Boolean(wasRaw));
          }
          stdout.write('\n');
          process.exit(1);
        } else if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
          }
        } else {
          value += ch;
        }
      }
    };

    stdin.on('data', onData);
  });
}

async function provisionSuperAdmin({ fullName, email, password, confirmPassword, allowProduction = false }) {
  const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
  const mongoUri =
    appEnv === 'test'
      ? process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0'
      : process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error('MONGODB_URI is required.');
  }
  const { dbName } = resolveEffectiveDbName({ uri: mongoUri, dbNameOverride: process.env.MONGODB_DB_NAME, appEnv });

  if (!allowProduction && isProductionTarget(appEnv, dbName)) {
    throw new Error('Production Super Admin provisioning requires explicit confirmation (--confirm-production).');
  }

  const cleanName = String(fullName || '').trim();
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (cleanName.length < 2 || cleanName.length > 100) {
    throw new Error('Owner name must be between 2 and 100 characters.');
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new Error('Please provide a valid owner email address.');
  }
  validateSuperAdminPassword(password);
  if (password !== confirmPassword) {
    throw new Error('Password confirmation does not match.');
  }

  const existingSuperAdmin = await User.findOne({ platformRole: 'super_admin' }).select('_id email').lean();
  if (existingSuperAdmin) {
    throw new Error('A Super Admin account already exists. Multiple Super Admins are forbidden.');
  }

  const existingEmail = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (existingEmail) {
    throw new Error(
      'An account with this email already exists. Refusing to convert an ordinary account into Super Admin.'
    );
  }

  const rawEnrollmentToken = crypto.randomBytes(32).toString('hex');
  const enrollmentTokenHash = crypto.createHash('sha256').update(rawEnrollmentToken).digest('hex');
  const enrollmentTokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const owner = await User.create({
    fullName: cleanName,
    email: normalizedEmail,
    password,
    phone: '+00 00000 00000',
    role: 'admin',
    platformRole: 'super_admin',
    accountType: null,
    emailVerifiedAt: null,
    accountStatus: 'active',
    isActive: true,
    mfaEnabled: false,
    mfaEnrollmentTokenHash: enrollmentTokenHash,
    mfaEnrollmentTokenExpiresAt: enrollmentTokenExpiresAt,
  });

  await PlatformAuditLog.create({
    actorUserId: owner._id,
    actorRole: 'super_admin',
    action: 'SUPER_ADMIN_PROVISIONED',
    targetType: 'user',
    targetId: String(owner._id),
    status: 'success',
    metadata: {
      appEnv,
      dbName,
      uriRedacted: sanitizeUriForLog(mongoUri),
    },
  });

  return {
    id: String(owner._id),
    fullName: owner.fullName,
    email: owner.email,
    platformRole: owner.platformRole,
    enrollmentToken: rawEnrollmentToken,
    enrollmentTokenExpiresAt: enrollmentTokenExpiresAt.toISOString(),
  };
}

if (require.main === module) {
  (async () => {
    rejectCliPasswordFlags();
    if (!process.stdin.isTTY) {
      throw new Error('seedSuperAdmin.js requires an interactive terminal (TTY).');
    }

    const hasProdConfirmFlag = process.argv.includes('--confirm-production');
    const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) throw new Error('MONGODB_URI is required.');
    const { dbName } = resolveEffectiveDbName({ uri: mongoUri, dbNameOverride: process.env.MONGODB_DB_NAME, appEnv });
    const isProdTarget = isProductionTarget(appEnv, dbName);

    if (isProdTarget && !hasProdConfirmFlag) {
      throw new Error('Production Super Admin provisioning requires the --confirm-production flag.');
    }

    console.log(`Target Environment: ${appEnv}`);
    console.log(`Target Database:    ${dbName} (${sanitizeUriForLog(mongoUri)})`);

    const fullName = await promptQuestion('Owner Full Name: ');
    const email = await promptQuestion('Owner Email Address: ');
    const password = await promptMaskedPassword('Owner Password (min 8 chars; strong unique passphrase recommended): ');
    const confirmPassword = await promptMaskedPassword('Confirm Password: ');
    if (isProdTarget) {
      const dbConfirm = await promptQuestion(`Type exact target database name (${dbName}) to confirm production provisioning: `);
      if (String(dbConfirm).trim() !== dbName) {
        console.log('Cancelled.');
        process.exit(0);
      }
    }
    const confirm = await promptQuestion('Type YES to provision the singleton Super Admin: ');

    if (String(confirm).trim() !== 'YES') {
      console.log('Cancelled.');
      process.exit(0);
    }

    await connectDB(mongoUri);
    await User.syncIndexes();
    const created = await provisionSuperAdmin({
      fullName,
      email,
      password,
      confirmPassword,
      allowProduction: isProdTarget && hasProdConfirmFlag,
    });
    console.log(`Super Admin provisioned successfully: ${created.email} (id: ${created.id})`);
    console.log(`One-time MFA Enrollment Token (valid 24h, store securely): ${created.enrollmentToken}`);
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error(`Provisioning failed: ${err.message}`);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}

module.exports = {
  isProductionTarget,
  validateSuperAdminPassword,
  rejectCliPasswordFlags,
  provisionSuperAdmin,
};
