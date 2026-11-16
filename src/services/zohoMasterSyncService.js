/**
 * zohoMasterSyncService.js
 * Handles importing Zoho Books master data into MongoDB.
 *
 * Root cause of missing data:
 *   - Zoho list endpoints (/contacts, /items) return summary fields only.
 *   - Addresses, contact_persons, and item tax details require individual GET calls.
 *   - This service fetches the list first, then enriches each record with a detail call.
 *   - Rate-limit safe: 1 detail call per record with no parallel bursting.
 */
const { fetchAllPages, zohoRequest } = require('./zohoApiClient');
const ZohoContact = require('../models/ZohoContact');
const ZohoItem = require('../models/ZohoItem');
const ZohoConfig = require('../models/ZohoConfig');
const { logger } = require('../middleware/errorHandler');

function getOrgId() {
  const orgId = process.env.ZOHO_ORGANIZATION_ID;
  if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID not configured');
  return orgId;
}

function parseDate(str) {
  if (!str) return null;
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

// ─── Contact mapping ──────────────────────────────────────────────────────────

function mapContactDoc(c, contactType, organizationId) {
  return {
    organizationId,
    zohoContactId: c.contact_id,
    contactType,
    contactName: c.contact_name || '',
    companyName: c.company_name || '',
    contactNumber: c.contact_number || '',
    customerSubType: c.customer_sub_type || '',
    email: c.email || '',
    phone: c.phone || '',
    mobile: c.mobile || '',
    website: c.website || '',
    gstNo: c.gst_no || c.gstin || '',
    gstTreatment: c.gst_treatment || '',
    taxTreatment: c.tax_treatment || '',
    placeOfContact: c.place_of_contact || '',
    currencyId: c.currency_id || '',
    currencyCode: c.currency_code || '',
    paymentTerms: c.payment_terms ?? null,
    paymentTermsLabel: c.payment_terms_label || '',
    creditLimit: c.credit_limit || 0,
    outstandingAmount: contactType === 'customer'
      ? (c.outstanding_receivable_amount || 0)
      : (c.outstanding_payable_amount || 0),
    billingAddress: {
      attention: c.billing_address?.attention || '',
      address: c.billing_address?.address || '',
      street2: c.billing_address?.street2 || '',
      city: c.billing_address?.city || '',
      state: c.billing_address?.state || '',
      zip: c.billing_address?.zip || '',
      country: c.billing_address?.country || '',
      phone: c.billing_address?.phone || '',
      fax: c.billing_address?.fax || '',
    },
    shippingAddress: {
      attention: c.shipping_address?.attention || '',
      address: c.shipping_address?.address || '',
      street2: c.shipping_address?.street2 || '',
      city: c.shipping_address?.city || '',
      state: c.shipping_address?.state || '',
      zip: c.shipping_address?.zip || '',
      country: c.shipping_address?.country || '',
      phone: c.shipping_address?.phone || '',
      fax: c.shipping_address?.fax || '',
    },
    contactPersons: (c.contact_persons || []).map(p => ({
      contactPersonId: p.contact_person_id || '',
      salutation: p.salutation || '',
      firstName: p.first_name || '',
      lastName: p.last_name || '',
      email: p.email || '',
      phone: p.phone || '',
      mobile: p.mobile || '',
      designation: p.designation || '',
      isPrimaryContact: p.is_primary_contact || false,
    })),
    status: c.status || 'active',
    isActive: c.status !== 'inactive',
    zohoCreatedTime: parseDate(c.created_time),
    zohoLastModifiedTime: parseDate(c.last_modified_time),
    customFields: c.custom_fields || [],
    lastSyncedAt: new Date(),
  };
}

// Fetch individual contact detail — returns addresses and contact_persons
async function fetchContactDetail(contactId) {
  try {
    const res = await zohoRequest('GET', `/contacts/${contactId}`, { retries: 1 });
    return res.contact || null;
  } catch (err) {
    logger.warn(`[ZohoSync] Detail fetch failed for contact ${contactId}: ${err.message}`);
    return null;
  }
}

// ─── Contacts sync ────────────────────────────────────────────────────────────

async function syncContacts(contactType) {
  const organizationId = getOrgId();
  const raw = await fetchAllPages('/contacts', 'contacts', { contact_type: contactType });

  let created = 0, updated = 0, errors = 0;

  for (const c of raw) {
    try {
      // Fetch individual detail to get billing_address, shipping_address, contact_persons
      // The list endpoint omits these fields entirely
      const detail = await fetchContactDetail(c.contact_id);
      const source = detail || c; // fall back to list data if detail fails

      const doc = mapContactDoc(source, contactType, organizationId);

      // Preserve non-empty values already stored — never overwrite with empty
      const existing = await ZohoContact.findOne(
        { organizationId, zohoContactId: c.contact_id },
        { billingAddress: 1, shippingAddress: 1, contactPersons: 1 }
      ).lean();

      if (existing) {
        // Only overwrite address if the new data is non-empty
        const newBillingHasData = Object.values(doc.billingAddress).some(v => v !== '');
        const newShippingHasData = Object.values(doc.shippingAddress).some(v => v !== '');
        if (!newBillingHasData && existing.billingAddress) {
          doc.billingAddress = existing.billingAddress;
        }
        if (!newShippingHasData && existing.shippingAddress) {
          doc.shippingAddress = existing.shippingAddress;
        }
        if (!doc.contactPersons.length && existing.contactPersons?.length) {
          doc.contactPersons = existing.contactPersons;
        }
      }

      const result = await ZohoContact.findOneAndUpdate(
        { organizationId, zohoContactId: c.contact_id },
        { $set: doc },
        { upsert: true, new: true }
      );
      if (result.createdAt?.getTime() === result.updatedAt?.getTime()) created++;
      else updated++;
    } catch (err) {
      errors++;
      logger.error(`[ZohoSync] Contact upsert failed for ${c.contact_id}: ${err.message}`);
    }
  }

  await ZohoConfig.updateOne({ isActive: true }, { lastConnectedAt: new Date() });
  logger.info(`[ZohoSync] ${contactType} sync complete — fetched: ${raw.length}, created: ${created}, updated: ${updated}, errors: ${errors}`);
  return { fetched: raw.length, created, updated, errors };
}

// ─── Item mapping ─────────────────────────────────────────────────────────────

function mapItemDoc(item, organizationId) {
  return {
    organizationId,
    zohoItemId: item.item_id,
    itemName: item.name || item.item_name || '',
    sku: item.sku || '',
    description: item.description || '',
    itemType: item.item_type || '',
    productType: item.product_type || '',
    hsnOrSac: item.hsn_or_sac || '',
    unit: item.unit || '',
    salesRate: item.rate != null ? String(item.rate) : null,
    purchaseRate: item.purchase_rate != null ? String(item.purchase_rate) : null,
    salesDescription: item.sales_description || '',
    purchaseDescription: item.purchase_description || '',
    salesAccountId: item.account_id || '',
    salesAccountName: item.account_name || '',
    purchaseAccountId: item.purchase_account_id || '',
    purchaseAccountName: item.purchase_account_name || '',
    inventoryAccountId: item.inventory_account_id || '',
    inventoryAccountName: item.inventory_account_name || '',
    taxId: item.tax_id || '',
    taxName: item.tax_name || '',
    // tax_percentage from list is 0 when no tax — use null to distinguish "no tax" from "0%"
    taxPercentage: (item.tax_percentage != null && item.tax_percentage !== 0) ? item.tax_percentage : null,
    taxType: item.tax_type || '',
    exemptionReason: item.exemption_reason || '',
    reorderLevel: item.reorder_level ?? null,
    openingStock: item.initial_stock ?? null,
    initialStockRate: item.initial_stock_rate != null ? String(item.initial_stock_rate) : null,
    status: item.status || 'active',
    isActive: item.status !== 'inactive',
    zohoCreatedTime: parseDate(item.created_time),
    zohoLastModifiedTime: parseDate(item.last_modified_time),
    customFields: item.custom_fields || [],
    lastSyncedAt: new Date(),
  };
}

// Fetch individual item detail — returns tax_id, tax_name, tax_percentage, item_tax_preferences
async function fetchItemDetail(itemId) {
  try {
    const res = await zohoRequest('GET', `/items/${itemId}`, { retries: 1 });
    return res.item || null;
  } catch (err) {
    logger.warn(`[ZohoSync] Detail fetch failed for item ${itemId}: ${err.message}`);
    return null;
  }
}

// ─── Items sync ───────────────────────────────────────────────────────────────

async function syncItems() {
  const organizationId = getOrgId();
  const raw = await fetchAllPages('/items', 'items', {});

  let created = 0, updated = 0, errors = 0;

  for (const item of raw) {
    try {
      // Fetch individual detail to get tax_id, tax_name, tax_percentage
      // The list endpoint returns tax_percentage: 0 for all items regardless of actual tax
      const detail = await fetchItemDetail(item.item_id);
      const source = detail || item;

      const doc = mapItemDoc(source, organizationId);

      const result = await ZohoItem.findOneAndUpdate(
        { organizationId, zohoItemId: item.item_id },
        { $set: doc },
        { upsert: true, new: true }
      );
      if (result.createdAt?.getTime() === result.updatedAt?.getTime()) created++;
      else updated++;
    } catch (err) {
      errors++;
      logger.error(`[ZohoSync] Item upsert failed for ${item.item_id}: ${err.message}`);
    }
  }

  logger.info(`[ZohoSync] Items sync complete — fetched: ${raw.length}, created: ${created}, updated: ${updated}, errors: ${errors}`);
  return { fetched: raw.length, created, updated, errors };
}

module.exports = { syncContacts, syncItems };
