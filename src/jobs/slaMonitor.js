const cron = require('node-cron');
const slaService = require('../services/slaService');
const logger = require('../middleware/errorHandler').logger;

/**
 * SLA Monitoring Cron Job
 * Runs every 5 minutes to check SLA status for all active vendor orders
 */
const startSLAMonitoring = () => {
  // Run every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    try {
      logger.info('Starting SLA batch check...');
      await slaService.batchCheckSLA();
      logger.info('SLA batch check completed successfully');
    } catch (error) {
      logger.error(`SLA batch check failed: ${error.message}`);
    }
  });
  
  logger.info('SLA monitoring cron job started (runs every 5 minutes)');
};

module.exports = { startSLAMonitoring };
