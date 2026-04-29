const mongoose = require('mongoose');
const { logger } = require('../middleware/errorHandler');
const path = require('path');

const autoSeedDatabase = async () => {
  try {
    if (process.env.DISABLE_AUTO_SEED === 'true') {
      console.log('⚠️  Auto-seeding is disabled via DISABLE_AUTO_SEED environment variable');
      return;
    }

    // Always ensure default admin/vendor users exist (idempotent)
    const { seedDefaultAdmin } = require('./seedData');
    await seedDefaultAdmin();

    // Check if DB already has data — if categories exist, skip full seed
    const Category = require('../models/Category');
    const categoryCount = await Category.countDocuments();

    if (categoryCount > 0) {
      console.log(`✅ Database already has ${categoryCount} categories — skipping full seed`);
      return;
    }

    // DB is empty — run full seed
    console.log('🔄 Empty database detected. Running full seed...');

    // Import and run the seed logic inline (without process.exit)
    const { runSeedWithoutExit } = require('./fullSeed');
    await runSeedWithoutExit();

    console.log('✅ Auto-seed completed successfully!');
    logger.info('Auto-seed completed');
  } catch (error) {
    console.error('❌ Auto-seeding failed:', error.message);
    logger.error('Auto-seeding error:', error);
    // Don't crash the server if seeding fails
  }
};

module.exports = { autoSeedDatabase };
