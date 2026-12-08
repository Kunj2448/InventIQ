const User = require('../models/User');
const { resolveAppEnv } = require('../config/db');

/**
 * Opt-in development-only demo user seeder.
 * Disabled in production/staging and never runs automatically on normal DB connection.
 */
const seedUsers = async () => {
  const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
  if (process.env.NODE_ENV === 'production' || appEnv === 'production' || appEnv === 'staging') {
    throw new Error('Demo user seeding is disabled in production and staging.');
  }

  if (process.env.ALLOW_DEMO_SEED !== 'true') {
    console.log('ℹ️ Demo user seeding skipped (set ALLOW_DEMO_SEED=true in development to opt in).');
    return;
  }

  const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
  const staffPassword = process.env.DEMO_STAFF_PASSWORD;
  if (!adminPassword || !staffPassword) {
    throw new Error('DEMO_ADMIN_PASSWORD and DEMO_STAFF_PASSWORD must be set when ALLOW_DEMO_SEED=true.');
  }

  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const admin = await User.create({
      fullName: 'Store Administrator',
      email: process.env.DEMO_ADMIN_EMAIL || 'admin@inventiq.local',
      password: adminPassword,
      phone: '+1 800-555-0199',
      role: 'admin',
      isActive: true,
    });

    await User.create({
      fullName: 'Store Staff',
      email: process.env.DEMO_STAFF_EMAIL || 'staff@inventiq.local',
      password: staffPassword,
      phone: '+1 800-555-0188',
      role: 'staff',
      isActive: true,
      createdBy: admin._id,
    });

    console.log('✅ Development demo accounts initialized (credentials not logged).');
  }
};

module.exports = seedUsers;
