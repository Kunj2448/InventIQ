const fs = require('fs');
const path = require('path');
const readline = require('readline');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Session = require('../models/Session');
const { logSecurityEvent } = require('../utils/securityLogger');

const MIN_PRODUCTION_PASSWORD_LENGTH = 12;
const BCRYPT_MAX_BYTES = 72;
const DISALLOWED_WEAK_PASSWORDS = new Set([
  'admin123',
  'staff123',
  'admin@123',
  'staff@123',
  'password',
  'password123',
  'changeme',
  '12345678',
  '123456789012',
]);

function validateStrongPassword(password, email = '') {
  if (typeof password !== 'string' || password.length < MIN_PRODUCTION_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PRODUCTION_PASSWORD_LENGTH} characters long.`;
  }
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    return `Password must not exceed ${BCRYPT_MAX_BYTES} UTF-8 bytes.`;
  }
  if (DISALLOWED_WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return 'Password matches a disallowed legacy or common weak password.';
  }
  const emailLocal = String(email || '').split('@')[0]?.toLowerCase() || '';
  const emailParts = emailLocal.split(/[._+-]+/).filter((part) => part.length >= 4);
  if (
    (emailLocal.length >= 3 && password.toLowerCase().includes(emailLocal)) ||
    emailParts.some((part) => password.toLowerCase().includes(part))
  ) {
    return 'Password must not contain the account email prefix.';
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include uppercase, lowercase, digit, and special characters.';
  }
  return null;
}

/**
 * Rotate an account password safely using User model bcrypt hashing,
 * preserve IDs/roles/references, revoke all active sessions, and verify
 * new password acceptance & previous hash invalidation without printing secrets.
 */
async function rotateAccountPassword({ email, newPassword, actor }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const policyError = validateStrongPassword(newPassword, normalizedEmail);
  if (policyError) {
    throw new Error(policyError);
  }

  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw new Error(`Account not found: ${normalizedEmail}`);
  }

  const previousHash = user.password;
  const matchesExisting = await bcrypt.compare(newPassword, previousHash);
  if (matchesExisting) {
    throw new Error(`New password for ${normalizedEmail} must differ from the current password.`);
  }

  user.password = newPassword;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  const now = new Date();
  const sessionResult = await Session.updateMany(
    { user: user._id, revokedAt: null },
    { $set: { revokedAt: now, revokedReason: 'password_rotated' } }
  );

  // Re-fetch and cryptographically verify new hash (never exposes hashes or plaintext)
  const verifiedUser = await User.findById(user._id).select('+password');
  const newPasswordWorks = await verifiedUser.comparePassword(newPassword);
  const hashChanged = verifiedUser.password !== previousHash;

  if (!newPasswordWorks || !hashChanged) {
    throw new Error(`Post-rotation password verification failed for ${normalizedEmail}.`);
  }

  await logSecurityEvent({
    actor: actor || { _id: verifiedUser._id, role: verifiedUser.role, fullName: verifiedUser.fullName },
    action: 'PASSWORD_CHANGED',
    moduleName: 'auth',
    description: `Production password rotated and active sessions revoked for ${verifiedUser.email}`,
    targetId: verifiedUser._id,
    metadata: {
      email: verifiedUser.email,
      role: verifiedUser.role,
      revokedSessions: sessionResult.modifiedCount || 0,
    },
  });

  return {
    userId: String(verifiedUser._id),
    employeeId: verifiedUser.employeeId,
    email: verifiedUser.email,
    role: verifiedUser.role,
    revokedSessions: sessionResult.modifiedCount || 0,
    verified: true,
  };
}

function promptText(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

function promptHidden(promptLabel) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Interactive TTY terminal is required for hidden password entry.'));
      return;
    }

    process.stdout.write(promptLabel);
    const stdin = process.stdin;
    const wasRaw = Boolean(stdin.isRaw);
    let value = '';

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(wasRaw);
      stdin.pause();
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          process.stdout.write('\n');
          cleanup();
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          process.stdout.write('\n');
          cleanup();
          reject(new Error('Password rotation cancelled by operator.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        value += ch;
        process.stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}

async function runCli() {
  dotenv.config();
  if (!process.env.MONGODB_URI) {
    const serverEnv = path.resolve(__dirname, '../../.env');
    if (fs.existsSync(serverEnv)) {
      dotenv.config({ path: serverEnv });
    }
  }

  // Reject visible password CLI arguments to prevent shell-history leakage
  const forbiddenFlag = process.argv.find((arg) => /pass(word)?/i.test(arg));
  if (forbiddenFlag) {
    throw new Error('Passwords must never be passed as command-line arguments. Use interactive hidden prompts only.');
  }

  const emailIdx = process.argv.indexOf('--email');
  const requestedEmail = emailIdx !== -1 ? String(process.argv[emailIdx + 1] || '').trim().toLowerCase() : null;

  await connectDB();

  const query = requestedEmail ? { email: requestedEmail } : {};
  const accounts = await User.find(query).sort({ role: 1, email: 1 }).select('email role employeeId fullName isActive');
  if (accounts.length === 0) {
    console.log('No matching accounts found.');
    await disconnectDB();
    return;
  }

  console.log('\nInventIQ Interactive Production Password Rotation');
  console.log('Policy: >= 12 chars, <= 72 bytes, upper/lower/digit/special, no legacy passwords.\n');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const acc of accounts) {
      const answer = await promptText(
        rl,
        `Rotate password for ${acc.email} (${acc.role}, ${acc.employeeId || 'no-emp-id'})? [Y/n]: `
      );
      if (answer && answer.toLowerCase() === 'n') {
        console.log(`Skipped ${acc.email}.\n`);
        continue;
      }

      rl.pause();
      const first = await promptHidden(`Enter new password for ${acc.email}: `);
      const confirm = await promptHidden(`Confirm new password for ${acc.email}: `);
      if (first !== confirm) {
        throw new Error(`Password confirmation did not match for ${acc.email}. Aborting.`);
      }

      const result = await rotateAccountPassword({ email: acc.email, newPassword: first });
      console.log(
        `✅ Rotated & verified ${result.email} (${result.role}); revoked ${result.revokedSessions} active session(s).\n`
      );
    }
  } finally {
    rl.close();
    await disconnectDB();
  }
}

if (require.main === module) {
  runCli().catch(async (err) => {
    console.error('❌ Password rotation aborted:', err.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}

module.exports = {
  MIN_PRODUCTION_PASSWORD_LENGTH,
  validateStrongPassword,
  rotateAccountPassword,
};

