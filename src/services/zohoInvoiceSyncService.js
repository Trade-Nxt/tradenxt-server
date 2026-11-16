/**
 * zohoInvoiceSyncService.js
 * Handles explicit (user-initiated) synchronization of TradeNXT invoices to Zoho Books.
 *
 * Financial safety guarantees:
 *   - Line items resolved ONLY via explicit ZohoProductMapping — no SKU fallback
 *   - Atomic state transitions prevent concurrent duplicate creation
 *   - Timeout scenario: marks as 'unknown', reconciles before allowing retry
 *   - Never retries a non-idempotent POST without reconciliation
 *   - Never silently changes invoice totals or omits line items
 *   - Sync blocked if ANY line item lacks a valid product mapping
 */
const Invoice = require('../models/Invoice');
const ZohoInvoiceSync = require('../models/ZohoInvoiceSync');
const { zohoRequest } = require('./zohoApiClient');
const { getClientMappingForInvoice, getVendorMappingForInvoice } = require('./zohoMappingService');
const { resolveInvoiceLineItems } = require('./zohoProductMappingService');
const { logger } = require('../middleware/errorHandler');

function getOrgId() {
  const orgId = process.env.ZOHO_ORGANIZATION_ID;
  if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID not configured');
  return orgId;
}

function formatDate(date) {
  if (!date) return new Date().toISOString().slice(0, 10);
  return new Date(date).toISOString().slice(0, 10);
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateInvoiceForSync(invoice, mapping, documentType) {
  const errors = [];
  if (!invoice) { errors.push('Invoice not found.'); return errors; }
  if (!mapping) {
    errors.push(documentType === 'customer_invoice'
      ? 'No active Zoho client mapping found for this invoice\'s customer. Map the client in Client Mapping first.'
      : 'No active Zoho vendor mapping found for this invoice\'s vendor. Map the vendor in Vendor Mapping first.');
  }
  if (!invoice.items?.length) errors.push('Invoice has no line items.');
  if (!invoice.invoiceDate) errors.push('Invoice date is missing.');
  if (!invoice.dueDate) errors.push('Due date is missing.');
  if ((invoice.totals?.grandTotal ?? invoice.amount ?? 0) <= 0) errors.push('Invoice total must be greater than zero.');
  return errors;
}

// ─── Reconciliation ───────────────────────────────────────────────────────────

async function reconcileUnknownSync(syncRecord) {
  const ref = syncRecord.reconciliationRef || syncRecord.tradeNxtInvoiceNumber;
  if (!ref) return false;

  try {
    const isInvoice = syncRecord.documentType === 'customer_invoice';
    const endpoint = isInvoice ? '/invoices' : '/bills';
    const dataKey = isInvoice ? 'invoices' : 'bills';
    const idKey = isInvoice ? 'invoice_id' : 'bill_id';
    const numKey = isInvoice ? 'invoice_number' : 'bill_number';

    // Search by reference_number (TradeNXT invoice number stored there)
    const response = await zohoRequest('GET', endpoint, { params: { reference_number: ref }, retries: 1 });
    const items = response[dataKey] || [];

    if (items.length > 0) {
      const found = items[0];
      await ZohoInvoiceSync.updateOne({ _id: syncRecord._id }, {
        syncStatus: 'synced',
        zohoDocumentId: found[idKey],
        zohoDocumentNumber: found[numKey],
        syncedAt: new Date(),
        reconciledAt: new Date(),
        lastError: null,
      });
      logger.info(`[ZohoInvoiceSync] Reconciled unknown sync for ${ref} → Zoho ID: ${found[idKey]}`);
      return true;
    }
  } catch (err) {
    logger.warn(`[ZohoInvoiceSync] Reconciliation failed for ${syncRecord.reconciliationRef}: ${err.message}`);
  }
  return false;
}

// ─── Shared sync core ─────────────────────────────────────────────────────────

async function performSync(invoiceId, userId, documentType) {
  const organizationId = getOrgId();
  const isCustomer = documentType === 'customer_invoice';

  const invoice = await Invoice.findById(invoiceId)
    .populate(isCustomer ? 'customerId' : 'vendorId',
      isCustomer ? 'companyName customerCode gstin' : 'companyName vendorCode gstin')
    .lean();

  if (!invoice) throw Object.assign(new Error('Invoice not found.'), { statusCode: 404 });

  if (isCustomer && invoice.isVendorInvoice) {
    throw Object.assign(new Error('This is a vendor invoice, not a customer invoice.'), { statusCode: 400 });
  }
  if (!isCustomer && !invoice.isVendorInvoice) {
    throw Object.assign(new Error('This is a customer invoice, not a vendor bill.'), { statusCode: 400 });
  }

  // Upsert sync record atomically
  let syncRecord = await ZohoInvoiceSync.findOneAndUpdate(
    { tradeNxtInvoiceId: invoiceId, organizationId, documentType },
    { $setOnInsert: { tradeNxtInvoiceId: invoiceId, tradeNxtInvoiceNumber: invoice.invoiceNumber, organizationId, documentType, syncStatus: 'not_synced' } },
    { upsert: true, new: true }
  );

  if (syncRecord.syncStatus === 'synced') {
    return { alreadySynced: true, zohoDocumentId: syncRecord.zohoDocumentId, zohoDocumentNumber: syncRecord.zohoDocumentNumber };
  }

  if (syncRecord.syncStatus === 'unknown') {
    const reconciled = await reconcileUnknownSync(syncRecord);
    if (reconciled) {
      syncRecord = await ZohoInvoiceSync.findById(syncRecord._id).lean();
      return { alreadySynced: true, reconciled: true, zohoDocumentId: syncRecord.zohoDocumentId };
    }
  }

  if (syncRecord.syncStatus === 'syncing') {
    throw Object.assign(new Error('This document is currently being synced. Please wait.'), { statusCode: 409 });
  }

  // Get contact mapping
  const entityId = isCustomer
    ? (invoice.customerId?._id || invoice.customerId)
    : (invoice.vendorId?._id || invoice.vendorId);

  const mapping = isCustomer
    ? await getClientMappingForInvoice(entityId)
    : await getVendorMappingForInvoice(entityId);

  // Validate header fields
  const validationErrors = validateInvoiceForSync(invoice, mapping, documentType);
  if (validationErrors.length) {
    throw Object.assign(new Error(validationErrors.join(' | ')), { statusCode: 422 });
  }

  // Resolve line items via explicit product mappings ONLY
  const { resolved: lineItems, unresolved } = await resolveInvoiceLineItems(invoice.items || [], organizationId);

  if (unresolved.length > 0) {
    const details = unresolved.map(u => `"${u.name}"${u.sku ? ` (SKU: ${u.sku})` : ''}`).join(', ');
    throw Object.assign(
      new Error(
        `Cannot sync: ${unresolved.length} line item(s) have no Zoho item mapping: ${details}. ` +
        `Go to Product Mapping to map these products before syncing this invoice.`
      ),
      { statusCode: 422, unmappedItems: unresolved }
    );
  }

  // Atomic lock — prevents concurrent duplicate creation
  const locked = await ZohoInvoiceSync.findOneAndUpdate(
    { _id: syncRecord._id, syncStatus: { $in: ['not_synced', 'failed', 'unknown'] } },
    {
      syncStatus: 'syncing',
      lastAttemptAt: new Date(),
      initiatedBy: userId,
      $inc: { attemptCount: 1 },
      reconciliationRef: invoice.invoiceNumber,
    },
    { new: true }
  );
  if (!locked) throw Object.assign(new Error('Sync already in progress or completed.'), { statusCode: 409 });

  // Build payload
  // Invoices: do NOT send invoice_number — Zoho auto-generates (e.g. TNXT/2026-27/087)
  // Bills: send bill_number using TradeNXT number — Zoho org has manual bill numbering
  // reference_number stores the TradeNXT number on both for traceability
  const payload = isCustomer
    ? {
        customer_id: mapping.zohoContactId,
        reference_number: invoice.invoiceNumber,
        date: formatDate(invoice.invoiceDate),
        due_date: formatDate(invoice.dueDate),
        notes: invoice.notes || '',
        line_items: lineItems,
      }
    : {
        vendor_id: mapping.zohoContactId,
        bill_number: invoice.invoiceNumber,
        reference_number: invoice.invoiceNumber,
        date: formatDate(invoice.invoiceDate),
        due_date: formatDate(invoice.dueDate),
        notes: invoice.notes || '',
        line_items: lineItems,
      };

  await ZohoInvoiceSync.updateOne({ _id: syncRecord._id }, { requestSnapshot: payload });

  const endpoint = isCustomer ? '/invoices' : '/bills';
  const responseKey = isCustomer ? 'invoice' : 'bill';
  const idKey = isCustomer ? 'invoice_id' : 'bill_id';
  const numKey = isCustomer ? 'invoice_number' : 'bill_number';

  try {
    const response = await zohoRequest('POST', endpoint, { data: payload, isIdempotent: false, retries: 0 });
    const doc = response[responseKey];

    await ZohoInvoiceSync.updateOne({ _id: syncRecord._id }, {
      syncStatus: 'synced',
      zohoDocumentId: doc[idKey],
      zohoDocumentNumber: doc[numKey],
      zohoContactId: mapping.zohoContactId,
      syncedAt: new Date(),
      lastError: null,
      responseSnapshot: { [idKey]: doc[idKey], [numKey]: doc[numKey], status: doc.status },
    });

    await Invoice.updateOne({ _id: invoiceId }, {
      zohoSyncStatus: 'synced',
      zohoInvoiceId: doc[idKey],
    });

    logger.info(`[ZohoInvoiceSync] ${documentType} ${invoice.invoiceNumber} synced → Zoho ID: ${doc[idKey]}`);
    return { success: true, zohoDocumentId: doc[idKey], zohoDocumentNumber: doc[numKey] };

  } catch (err) {
    const isTimeout = err.zohoCode === 'ZOHO_TIMEOUT' || err.zohoCode === 'ZOHO_NETWORK_ERROR';
    const newStatus = isTimeout ? 'unknown' : 'failed';

    await ZohoInvoiceSync.updateOne({ _id: syncRecord._id }, {
      syncStatus: newStatus,
      lastError: err.message,
      lastErrorCode: err.zohoCode || null,
    });
    await Invoice.updateOne({ _id: invoiceId }, { zohoSyncStatus: 'failed' });

    if (isTimeout) {
      throw Object.assign(
        new Error('Request timed out. The document may or may not have been created in Zoho. Status marked as unknown — reconciliation will run on next attempt.'),
        { statusCode: 504 }
      );
    }
    throw err;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

async function syncCustomerInvoice(invoiceId, userId) {
  return performSync(invoiceId, userId, 'customer_invoice');
}

async function syncVendorBill(invoiceId, userId) {
  return performSync(invoiceId, userId, 'vendor_bill');
}

// ─── List helpers ─────────────────────────────────────────────────────────────

async function getCustomerInvoicesForSync({ page = 1, limit = 20, syncStatus, search, startDate, endDate } = {}) {
  const organizationId = getOrgId();
  const filter = { isVendorInvoice: { $ne: true } };
  if (search) filter.invoiceNumber = { $regex: search, $options: 'i' };
  if (startDate || endDate) {
    filter.invoiceDate = {};
    if (startDate) filter.invoiceDate.$gte = new Date(startDate);
    if (endDate) filter.invoiceDate.$lte = new Date(endDate);
  }

  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .populate('customerId', 'companyName customerCode')
      .sort({ invoiceDate: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Invoice.countDocuments(filter),
  ]);

  const invoiceIds = invoices.map(i => i._id);
  const syncRecords = await ZohoInvoiceSync.find({
    tradeNxtInvoiceId: { $in: invoiceIds },
    organizationId,
    documentType: 'customer_invoice',
  }).lean();

  const syncMap = {};
  syncRecords.forEach(s => { syncMap[s.tradeNxtInvoiceId.toString()] = s; });

  const result = invoices.map(inv => ({ ...inv, zohoSync: syncMap[inv._id.toString()] || null }));
  const filtered = syncStatus ? result.filter(r => (r.zohoSync?.syncStatus || 'not_synced') === syncStatus) : result;

  return { invoices: filtered, total, pages: Math.ceil(total / limit) };
}

async function getVendorBillsForSync({ page = 1, limit = 20, syncStatus, search, startDate, endDate } = {}) {
  const organizationId = getOrgId();
  const filter = { isVendorInvoice: true };
  if (search) filter.invoiceNumber = { $regex: search, $options: 'i' };
  if (startDate || endDate) {
    filter.invoiceDate = {};
    if (startDate) filter.invoiceDate.$gte = new Date(startDate);
    if (endDate) filter.invoiceDate.$lte = new Date(endDate);
  }

  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .populate('vendorId', 'companyName vendorCode')
      .sort({ invoiceDate: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Invoice.countDocuments(filter),
  ]);

  const invoiceIds = invoices.map(i => i._id);
  const syncRecords = await ZohoInvoiceSync.find({
    tradeNxtInvoiceId: { $in: invoiceIds },
    organizationId,
    documentType: 'vendor_bill',
  }).lean();

  const syncMap = {};
  syncRecords.forEach(s => { syncMap[s.tradeNxtInvoiceId.toString()] = s; });

  const result = invoices.map(inv => ({ ...inv, zohoSync: syncMap[inv._id.toString()] || null }));
  const filtered = syncStatus ? result.filter(r => (r.zohoSync?.syncStatus || 'not_synced') === syncStatus) : result;

  return { invoices: filtered, total, pages: Math.ceil(total / limit) };
}

async function getSyncHistory(invoiceId) {
  const organizationId = getOrgId();
  return ZohoInvoiceSync.find({ tradeNxtInvoiceId: invoiceId, organizationId })
    .sort({ updatedAt: -1 })
    .lean();
}

module.exports = {
  syncCustomerInvoice,
  syncVendorBill,
  getCustomerInvoicesForSync,
  getVendorBillsForSync,
  getSyncHistory,
};
