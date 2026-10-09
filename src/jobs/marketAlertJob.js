const cron = require('node-cron');
const PriceHistory = require('../models/PriceHistory');
const { sendNotification } = require('../services/notificationService');
const { buildPriceIntelligence } = require('../services/priceIntelligenceEngine');
const { logger } = require('../middleware/errorHandler');

const ALERT_THRESHOLDS = {
  SIGNIFICANT_DROP: -5,
  SIGNIFICANT_RISE: 5,
  HIGH_VOLATILITY: 15
};

async function runMarketAlertCheck() {
  logger.info('[MarketAlert] Starting daily market alert check...');

  const recentCutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const recentHistory = await PriceHistory.distinct('productId', { recordedAt: { $gte: recentCutoff } });

  if (!recentHistory.length) {
    logger.info('[MarketAlert] No recent price updates found. Skipping.');
    return { checked: 0, alerts: 0 };
  }

  let alertCount = 0;
  const alertsSent = [];

  for (const productId of recentHistory) {
    try {
      const intel = await buildPriceIntelligence(productId.toString(), { lookbackDays: 30 });
      if (intel.status !== 'ok' || !intel.statistics) continue;

      const { priceChangePercent, volatilityPercent, estimatedCurrentPrice } = intel.statistics;
      const alerts = [];

      if (priceChangePercent !== null && priceChangePercent <= ALERT_THRESHOLDS.SIGNIFICANT_DROP) {
        alerts.push({
          type: 'price_drop',
          title: `Price Drop Alert: ${intel.productName}`,
          message: `${intel.productName} prices have decreased by ${Math.abs(priceChangePercent).toFixed(1)}% over the last 30 days. Current estimated price: ₹${estimatedCurrentPrice}. Review pending quotations before finalizing purchases.`,
          priority: priceChangePercent <= -10 ? 'high' : 'normal'
        });
      }

      if (priceChangePercent !== null && priceChangePercent >= ALERT_THRESHOLDS.SIGNIFICANT_RISE) {
        alerts.push({
          type: 'price_rise',
          title: `Price Rise Alert: ${intel.productName}`,
          message: `${intel.productName} prices have increased by ${priceChangePercent.toFixed(1)}% over the last 30 days. Current estimated price: ₹${estimatedCurrentPrice}. Consider locking in prices with vendors soon.`,
          priority: priceChangePercent >= 10 ? 'high' : 'normal'
        });
      }

      if (volatilityPercent >= ALERT_THRESHOLDS.HIGH_VOLATILITY) {
        alerts.push({
          type: 'high_volatility',
          title: `High Price Volatility: ${intel.productName}`,
          message: `${intel.productName} is showing high price volatility (${volatilityPercent.toFixed(1)}%). Exercise caution when evaluating vendor quotations for this product.`,
          priority: 'normal'
        });
      }

      for (const alert of alerts) {
        await sendNotification({
          recipientRole: 'central_admin',
          type: `market_alert_${alert.type}`,
          title: alert.title,
          message: alert.message,
          priority: alert.priority,
          data: { productId: productId.toString() }
        });
        alertsSent.push({ productId, type: alert.type });
        alertCount++;
      }
    } catch (err) {
      logger.error(`[MarketAlert] Error checking product ${productId}: ${err.message}`);
    }
  }

  logger.info(`[MarketAlert] Check complete. Checked ${recentHistory.length} products, sent ${alertCount} alerts.`);
  return { checked: recentHistory.length, alerts: alertCount, alertsSent };
}

function startMarketAlertJob() {
  cron.schedule('0 7 * * *', async () => {
    try {
      await runMarketAlertCheck();
    } catch (err) {
      logger.error(`[MarketAlert] Cron job failed: ${err.message}`);
    }
  });
  logger.info('Market alert cron job started (runs daily at 07:00)');
}

module.exports = { startMarketAlertJob, runMarketAlertCheck };
