const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');

dotenv.config();
if (!process.env.MONGODB_URI) {
  const serverEnv = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(serverEnv)) {
    dotenv.config({ path: serverEnv });
  }
}

/**
 * Explicit initial Admin provisioning script.
 * Usage:
 *   INITIAL_ADMIN_EMAIL=... INITIAL_ADMIN_PASSWORD=... node src/scripts/seedAdmin.js
 */
async function seedInitialAdmin() {
  const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD || '';
  const fullName = (process.env.INITIAL_ADMIN_NAME || 'System Administrator').trim();
  const phone = (process.env.INITIAL_ADMIN_PHONE || '+1 800-555-0100').trim();

  if (!email || !password || password.length < 8) {
    console.error('❌ INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (min 8 chars) are required.');
    process.exit(1);
  }

  await connectDB();

  const existingAdmin = await User.findOne({ role: 'admin' });
  if (existingAdmin) {
    console.log(`ℹ️ An admin account already exists (${existingAdmin.email}). No changes made.`);
    await mongoose.disconnect();
    process.exit(0);
  }

  const admin = await User.create({
    fullName,
    email,
    password,
    phone,
    role: 'admin',
    isActive: true,
  });

  console.log(`✅ Initial Admin account provisioned for ${admin.email}.`);
  await disconnectDB();
  process.exit(0);
}

seedInitialAdmin().catch(async (err) => {
  console.error('❌ Failed to provision initial Admin:', err.message);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
