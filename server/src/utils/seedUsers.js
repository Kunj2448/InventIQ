const User = require('../models/User');

/**
 * Seed initial Admin and Staff user accounts if database is empty
 */
const seedUsers = async () => {
  try {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      console.log('🌱 No users found. Initializing default Admin and Staff accounts...');

      const admin = await User.create({
        fullName: 'Kunj Vaghani (Admin)',
        email: 'admin@inventiq.com',
        password: 'admin123',
        phone: '+1 800-555-0199',
        role: 'admin',
        isActive: true,
      });

      await User.create({
        fullName: 'Sam Rivera (Staff)',
        email: 'staff@inventiq.com',
        password: 'staff123',
        phone: '+1 800-555-0188',
        role: 'staff',
        isActive: true,
        createdBy: admin._id,
      });

      console.log('✅ Seeded default authentication accounts:');
      console.log('   🔑 Admin: admin@inventiq.com / admin123');
      console.log('   🔑 Staff: staff@inventiq.com / staff123');
    }
  } catch (error) {
    console.error('⚠️ Default user seeding notice:', error.message);
  }
};

module.exports = seedUsers;
