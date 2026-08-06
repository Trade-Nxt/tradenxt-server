const { logger } = require('../middleware/errorHandler');

const AUTO_SEED_ENVS = ['development', 'local'];

const autoSeedDatabase = async () => {
  const env = process.env.NODE_ENV || 'local';

  if (!AUTO_SEED_ENVS.includes(env)) {
    console.log(`⏭  Auto-seed skipped — NODE_ENV is "${env}"`);
    return;
  }

  if (process.env.DISABLE_AUTO_SEED === 'true') {
    console.log('⚠️  Auto-seed disabled via DISABLE_AUTO_SEED=true');
    return;
  }

  try {
    console.log(`🌱 Auto-seeding demo data for "${env}" environment...`);
    const { runSeed } = require('../../scripts/seedDemoReadyData');
    await runSeed();
    console.log('✅ Auto-seed completed');
    logger.info('Auto-seed completed');
  } catch (error) {
    console.error('❌ Auto-seed failed:', error.message);
    logger.error('Auto-seed error:', error);
  }
};

module.exports = { autoSeedDatabase };
