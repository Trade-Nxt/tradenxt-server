const mongoose = require('mongoose');
const { logger } = require('../middleware/errorHandler');
const { execSync } = require('child_process');
const path = require('path');

const autoSeedDatabase = async () => {
  try {
    // Check if auto-seeding is disabled via environment variable
    if (process.env.DISABLE_AUTO_SEED === 'true') {
      console.log('⚠️  Auto-seeding is disabled via DISABLE_AUTO_SEED environment variable');
      logger.info('Auto-seeding disabled by configuration');
      return;
    }

    // Ensure DB connection is ready
    if (!mongoose.connection || mongoose.connection.readyState !== 1) {
      console.log('⚠️  Database not connected. Skipping auto-seed.');
      return;
    }

    console.log('🔄 Auto-seed enabled. Clearing database and reseeding with fresh data...');
    logger.info('Auto-seed initiated - clearing all collections');

    // Drop all collections to ensure clean state and avoid schema conflicts
    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
      if (!collection.collectionName.startsWith('system.')) {
        try {
          await collection.drop();
          console.log(`   ✓ Dropped collection: ${collection.collectionName}`);
        } catch (error) {
          // Ignore errors if collection doesn't exist
          if (error.code !== 26) { // 26 = NamespaceNotFound
            console.log(`   ⚠ Could not drop ${collection.collectionName}: ${error.message}`);
          }
        }
      }
    }
    console.log('🧹 All collections dropped');

    // Run the seed script
    const seedScriptPath = path.join(__dirname, '../../scripts/seedData.js');
    execSync(`node ${seedScriptPath}`, { 
      stdio: 'inherit',
      cwd: path.join(__dirname, '../..')
    });

    console.log('✅ Auto-seed completed successfully!');
    logger.info('Auto-seed completed');
  } catch (error) {
    console.error('❌ Auto-seeding failed:', error.message);
    logger.error('Auto-seeding error:', error);
    // Don't crash the server if seeding fails
  }
};

module.exports = { autoSeedDatabase };
