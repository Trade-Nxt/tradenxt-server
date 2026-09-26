const cron = require('node-cron');
const slaService = require('../services/slaService');
const logger = require('../middleware/errorHandler').logger;

/**
 * SLA Monitoring Cron Job
 * Runs every 5 minutes to check SLA status for all active vendor orders
 * 
 * SLA Levels:
 * Level 1: 2 hours  → breached
 * Level 2: 12 hours → high_priority  
 * Level 3: 24 hours → auto-acknowledge & auto-accept
 */
const startSLAMonitoring = () => {
  // Run every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    try {
      await slaService.batchCheckSLA();
    } catch (error) {
      logger.error(`SLA batch check failed: ${error.message}`);
    }
  });

  // Run daily at midnight — expire contracts & send alerts
  cron.schedule('0 0 * * *', async () => {
    try {
      const VendorRateContract = require('../models/VendorRateContract');
      const { sendNotification } = require('../services/notificationService');
      const now = new Date();

      // Auto-expire
      const expired = await VendorRateContract.updateMany(
        { status: 'active', validTo: { $lt: now } },
        { $set: { status: 'expired' } }
      );
      if (expired.modifiedCount > 0) {
        logger.info(`Auto-expired ${expired.modifiedCount} vendor rate contracts`);
      }

      // Expiry alerts (30, 15, 7 days)
      for (const { days, field } of [
        { days: 30, field: 'thirtyDay' },
        { days: 15, field: 'fifteenDay' },
        { days: 7, field: 'sevenDay' }
      ]) {
        const futureDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
        const expiring = await VendorRateContract.find({
          status: 'active',
          validTo: { $gte: now, $lte: futureDate },
          [`expiryAlertSent.${field}`]: false
        }).populate('vendorId', 'companyName');

        for (const contract of expiring) {
          await sendNotification({
            type: 'contract_expiring',
            title: `Contract Expiring in ${days} Days`,
            message: `Rate contract ${contract.contractNumber} with ${contract.vendorId?.companyName} expires on ${contract.validTo.toLocaleDateString()}`,
            priority: days <= 7 ? 'high' : 'normal'
          });
          contract.expiryAlertSent[field] = true;
          await contract.save();
        }
      }
    } catch (error) {
      logger.error(`Contract expiry check failed: ${error.message}`);
    }
  });
  
  // Run daily at 00:05 — consolidated NET invoice generation
  cron.schedule('5 0 * * *', async () => {
    try {
      const { runConsolidatedInvoicing } = require('../services/consolidatedInvoiceService');
      const results = await runConsolidatedInvoicing();
      logger.info(`Consolidated invoicing complete: ${results.generated} generated, ${results.skipped} skipped, ${results.errors.length} errors`);
      if (results.errors.length > 0) {
        logger.error(`Consolidated invoicing errors: ${JSON.stringify(results.errors)}`);
      }
    } catch (error) {
      logger.error(`Consolidated invoicing cron failed: ${error.message}`);
    }
  });

  // Run daily at 00:10 — close expired Net-term billing cycles by creating ClientPayment records
  cron.schedule('10 0 * * *', async () => {
    try {
      const Invoice = require('../models/Invoice');
      const ClientPayment = require('../models/ClientPayment');
      const { createPaymentForConsolidatedInvoice } = require('../services/paymentService');

      // Find all consolidated invoices whose dueDate has passed and have no ClientPayment yet
      const expiredInvoices = await Invoice.find({
        invoiceType: 'consolidated',
        isVendorInvoice: { $ne: true },
        status: { $in: ['sent', 'overdue'] },
        dueDate: { $lte: new Date() }
      }).select('_id invoiceNumber customerId branchId dueDate amount totals items orderIds paymentTerms');

      let created = 0, skipped = 0;
      for (const inv of expiredInvoices) {
        const exists = await ClientPayment.exists({ consolidatedInvoiceId: inv._id });
        if (exists) { skipped++; continue; }
        await createPaymentForConsolidatedInvoice(inv);
        created++;
      }
      logger.info(`Billing cycle close: ${created} ClientPayments created, ${skipped} already existed`);
    } catch (error) {
      logger.error(`Billing cycle close cron failed: ${error.message}`);
    }
  });

  logger.info('SLA monitoring cron job started (runs every 5 minutes)');
  logger.info('Contract expiry check cron job started (runs daily at midnight)');
  logger.info('Consolidated invoicing cron job started (runs daily at 00:05)');
  logger.info('Billing cycle close cron job started (runs daily at 00:10)');
};

module.exports = { startSLAMonitoring };
