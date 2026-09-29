const cron = require('node-cron');
const { v4: uuidv4 } = require('uuid');
const Customer = require('../models/Customer');
const Vendor = require('../models/Vendor');
const Invoice = require('../models/Invoice');
const ZohoSyncLog = require('../models/ZohoSyncLog');
const zohoService = require('../services/zohoService');
const logger = require('../middleware/errorHandler').logger;

// ─── Individual sync handlers ─────────────────────────────────────────────────

async function syncCustomer(customer, runId) {
  const log = await ZohoSyncLog.findOneAndUpdate(
    { entityType: 'customer', entityId: customer._id },
    {
      entityType: 'customer',
      entityId: customer._id,
      entityRef: customer.customerCode,
      zohoEntityType: 'contact',
      status: 'pending',
      runId,
      lastAttemptAt: new Date(),
      $inc: { attemptCount: 1 }
    },
    { upsert: true, new: true }
  );

  try {
    const zohoContact = await zohoService.createCustomerContact(customer);
    const zohoId = zohoContact.contact_id;

    await Customer.updateOne({ _id: customer._id }, { zohoSyncStatus: 'synced', zohoContactId: zohoId });

    log.status = 'synced';
    log.zohoId = zohoId;
    log.syncedAt = new Date();
    log.errorMessage = null;
    await log.save();

    return { success: true };
  } catch (err) {
    await Customer.updateOne({ _id: customer._id }, { zohoSyncStatus: 'failed' });
    log.status = 'failed';
    log.errorMessage = err.message;
    await log.save();
    return { success: false, error: err.message };
  }
}

async function syncVendor(vendor, runId) {
  const log = await ZohoSyncLog.findOneAndUpdate(
    { entityType: 'vendor', entityId: vendor._id },
    {
      entityType: 'vendor',
      entityId: vendor._id,
      entityRef: vendor.vendorCode,
      zohoEntityType: 'contact',
      status: 'pending',
      runId,
      lastAttemptAt: new Date(),
      $inc: { attemptCount: 1 }
    },
    { upsert: true, new: true }
  );

  try {
    const zohoContact = await zohoService.createVendorContact(vendor);
    const zohoId = zohoContact.contact_id;

    await Vendor.updateOne({ _id: vendor._id }, { zohoSyncStatus: 'synced', zohoContactId: zohoId });

    log.status = 'synced';
    log.zohoId = zohoId;
    log.syncedAt = new Date();
    log.errorMessage = null;
    await log.save();

    return { success: true };
  } catch (err) {
    await Vendor.updateOne({ _id: vendor._id }, { zohoSyncStatus: 'failed' });
    log.status = 'failed';
    log.errorMessage = err.message;
    await log.save();
    return { success: false, error: err.message };
  }
}

async function syncClientInvoice(invoice, runId) {
  const log = await ZohoSyncLog.findOneAndUpdate(
    { entityType: 'client_invoice', entityId: invoice._id },
    {
      entityType: 'client_invoice',
      entityId: invoice._id,
      entityRef: invoice.invoiceNumber,
      zohoEntityType: 'invoice',
      status: 'pending',
      runId,
      lastAttemptAt: new Date(),
      $inc: { attemptCount: 1 }
    },
    { upsert: true, new: true }
  );

  try {
    let customer = await Customer.findById(invoice.customerId).select('zohoContactId zohoSyncStatus companyName customerCode');

    if (!customer) {
      log.status = 'failed';
      log.errorMessage = 'Customer not found for this invoice';
      await log.save();
      return { success: false, error: log.errorMessage };
    }

    if (!customer.zohoContactId) {
      const fullCustomer = await Customer.findById(invoice.customerId);
      const customerResult = await syncCustomer(fullCustomer, runId);
      if (!customerResult.success) {
        log.status = 'failed';
        log.errorMessage = `Customer sync failed: ${customerResult.error}`;
        await log.save();
        await Invoice.updateOne({ _id: invoice._id }, { zohoSyncStatus: 'failed' });
        return { success: false, error: log.errorMessage };
      }
      customer = await Customer.findById(invoice.customerId).select('zohoContactId');
    }

    const zohoInvoice = await zohoService.createSalesInvoice(invoice, customer.zohoContactId);
    const zohoId = zohoInvoice.invoice_id;

    await Invoice.updateOne({ _id: invoice._id }, { zohoSyncStatus: 'synced', zohoInvoiceId: zohoId });

    log.status = 'synced';
    log.zohoId = zohoId;
    log.syncedAt = new Date();
    log.errorMessage = null;
    await log.save();

    return { success: true };
  } catch (err) {
    await Invoice.updateOne({ _id: invoice._id }, { zohoSyncStatus: 'failed' });
    log.status = 'failed';
    log.errorMessage = err.message;
    await log.save();
    return { success: false, error: err.message };
  }
}

async function syncVendorBill(invoice, runId) {
  const log = await ZohoSyncLog.findOneAndUpdate(
    { entityType: 'vendor_bill', entityId: invoice._id },
    {
      entityType: 'vendor_bill',
      entityId: invoice._id,
      entityRef: invoice.invoiceNumber,
      zohoEntityType: 'bill',
      status: 'pending',
      runId,
      lastAttemptAt: new Date(),
      $inc: { attemptCount: 1 }
    },
    { upsert: true, new: true }
  );

  try {
    let vendor = await Vendor.findById(invoice.vendorId).select('zohoContactId zohoSyncStatus companyName vendorCode');

    if (!vendor) {
      log.status = 'failed';
      log.errorMessage = 'Vendor not found for this invoice';
      await log.save();
      return { success: false, error: log.errorMessage };
    }

    if (!vendor.zohoContactId) {
      const fullVendor = await Vendor.findById(invoice.vendorId);
      const vendorResult = await syncVendor(fullVendor, runId);
      if (!vendorResult.success) {
        log.status = 'failed';
        log.errorMessage = `Vendor sync failed: ${vendorResult.error}`;
        await log.save();
        await Invoice.updateOne({ _id: invoice._id }, { zohoSyncStatus: 'failed' });
        return { success: false, error: log.errorMessage };
      }
      vendor = await Vendor.findById(invoice.vendorId).select('zohoContactId');
    }

    const zohoBill = await zohoService.createVendorBill(invoice, vendor.zohoContactId);
    const zohoId = zohoBill.bill_id;

    await Invoice.updateOne({ _id: invoice._id }, { zohoSyncStatus: 'synced', zohoInvoiceId: zohoId });

    log.status = 'synced';
    log.zohoId = zohoId;
    log.syncedAt = new Date();
    log.errorMessage = null;
    await log.save();

    return { success: true };
  } catch (err) {
    await Invoice.updateOne({ _id: invoice._id }, { zohoSyncStatus: 'failed' });
    log.status = 'failed';
    log.errorMessage = err.message;
    await log.save();
    return { success: false, error: err.message };
  }
}

// ─── Main nightly sync runner ─────────────────────────────────────────────────

async function runZohoNightlySync() {
  const runId = uuidv4();
  const results = { runId, customers: 0, vendors: 0, clientInvoices: 0, vendorBills: 0, errors: [] };

  logger.info(`[ZohoSync] Nightly sync started — runId: ${runId}`);

  // 1. Pending + failed customers (main_admin only)
  const pendingCustomers = await Customer.find({ zohoSyncStatus: 'pending', customerType: 'main_admin' })
    .select('_id customerCode companyName gstin gstNumber panNumber contactDetails billToAddress settings');
  for (const c of pendingCustomers) {
    const r = await syncCustomer(c, runId);
    if (r.success) results.customers++; else results.errors.push(`Customer ${c.customerCode}: ${r.error}`);
  }

  const failedCustomers = await Customer.find({ zohoSyncStatus: 'failed', customerType: 'main_admin' })
    .select('_id customerCode companyName gstin gstNumber panNumber contactDetails billToAddress settings');
  for (const c of failedCustomers) {
    const existingLog = await ZohoSyncLog.findOne({ entityType: 'customer', entityId: c._id });
    if (existingLog && existingLog.attemptCount >= 3) continue;
    const r = await syncCustomer(c, runId);
    if (r.success) results.customers++; else results.errors.push(`Customer retry ${c.customerCode}: ${r.error}`);
  }

  // 2. Pending + failed vendors
  const pendingVendors = await Vendor.find({ zohoSyncStatus: 'pending' })
    .select('_id vendorCode companyName gstin pan contactPerson address paymentTerms');
  for (const v of pendingVendors) {
    const r = await syncVendor(v, runId);
    if (r.success) results.vendors++; else results.errors.push(`Vendor ${v.vendorCode}: ${r.error}`);
  }

  const failedVendors = await Vendor.find({ zohoSyncStatus: 'failed' })
    .select('_id vendorCode companyName gstin pan contactPerson address paymentTerms');
  for (const v of failedVendors) {
    const existingLog = await ZohoSyncLog.findOne({ entityType: 'vendor', entityId: v._id });
    if (existingLog && existingLog.attemptCount >= 3) continue;
    const r = await syncVendor(v, runId);
    if (r.success) results.vendors++; else results.errors.push(`Vendor retry ${v.vendorCode}: ${r.error}`);
  }

  // 3. Pending + failed client invoices (consolidated only)
  const pendingClientInvoices = await Invoice.find({ zohoSyncStatus: 'pending', isVendorInvoice: { $ne: true }, invoiceType: 'consolidated' })
    .select('_id invoiceNumber customerId invoiceDate dueDate paymentTerms items totals amount notes');
  for (const inv of pendingClientInvoices) {
    const r = await syncClientInvoice(inv, runId);
    if (r.success) results.clientInvoices++; else results.errors.push(`Client invoice ${inv.invoiceNumber}: ${r.error}`);
  }

  const failedClientInvoices = await Invoice.find({ zohoSyncStatus: 'failed', isVendorInvoice: { $ne: true }, invoiceType: 'consolidated' })
    .select('_id invoiceNumber customerId invoiceDate dueDate paymentTerms items totals amount notes');
  for (const inv of failedClientInvoices) {
    const existingLog = await ZohoSyncLog.findOne({ entityType: 'client_invoice', entityId: inv._id });
    if (existingLog && existingLog.attemptCount >= 3) continue;
    const r = await syncClientInvoice(inv, runId);
    if (r.success) results.clientInvoices++; else results.errors.push(`Client invoice retry ${inv.invoiceNumber}: ${r.error}`);
  }

  // 4. Pending + failed vendor bills (3-way match approved)
  const pendingVendorBills = await Invoice.find({ zohoSyncStatus: 'pending', isVendorInvoice: true, 'threeWayMatch.status': 'approved' })
    .select('_id invoiceNumber vendorId invoiceDate dueDate items totals amount notes');
  for (const inv of pendingVendorBills) {
    const r = await syncVendorBill(inv, runId);
    if (r.success) results.vendorBills++; else results.errors.push(`Vendor bill ${inv.invoiceNumber}: ${r.error}`);
  }

  const failedVendorBills = await Invoice.find({ zohoSyncStatus: 'failed', isVendorInvoice: true, 'threeWayMatch.status': 'approved' })
    .select('_id invoiceNumber vendorId invoiceDate dueDate items totals amount notes');
  for (const inv of failedVendorBills) {
    const existingLog = await ZohoSyncLog.findOne({ entityType: 'vendor_bill', entityId: inv._id });
    if (existingLog && existingLog.attemptCount >= 3) continue;
    const r = await syncVendorBill(inv, runId);
    if (r.success) results.vendorBills++; else results.errors.push(`Vendor bill retry ${inv.invoiceNumber}: ${r.error}`);
  }

  logger.info(`[ZohoSync] Complete — customers: ${results.customers}, vendors: ${results.vendors}, clientInvoices: ${results.clientInvoices}, vendorBills: ${results.vendorBills}, errors: ${results.errors.length}`);
  if (results.errors.length > 0) logger.error(`[ZohoSync] Errors: ${results.errors.join(' | ')}`);

  return results;
}

// ─── Cron registration ────────────────────────────────────────────────────────

function startZohoSyncJob() {
  // 00:15 daily — after existing jobs at 00:00, 00:05, 00:10
  cron.schedule('15 0 * * *', async () => {
    try {
      await runZohoNightlySync();
    } catch (error) {
      logger.error(`[ZohoSync] Cron failed: ${error.message}`);
    }
  });

  logger.info('[ZohoSync] Nightly sync cron job started (runs daily at 00:15)');
}

module.exports = { startZohoSyncJob, runZohoNightlySync };
