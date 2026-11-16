/**
 * zohoMappingService.js
 * Manages TradeNXT ↔ Zoho Books contact mappings.
 * Enforces: one active mapping per TradeNXT entity per Zoho org.
 * Allows: multiple TradeNXT entities → one Zoho contact.
 */
const ZohoClientMapping = require('../models/ZohoClientMapping');
const ZohoVendorMapping = require('../models/ZohoVendorMapping');
const ZohoContact = require('../models/ZohoContact');
const Customer = require('../models/Customer');
const Vendor = require('../models/Vendor');

function getOrgId() {
  const orgId = process.env.ZOHO_ORGANIZATION_ID;
  if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID not configured');
  return orgId;
}

// ─── Client Mappings ──────────────────────────────────────────────────────────

async function getClientMappings({ page = 1, limit = 20, search = '', status = 'active' } = {}) {
  const organizationId = getOrgId();
  const filter = { organizationId };
  if (status) filter.status = status;

  const [mappings, total] = await Promise.all([
    ZohoClientMapping.find(filter)
      .populate('tradeNxtClientId', 'companyName customerCode customerType branchName gstin')
      .populate('tradeNxtBranchId', 'companyName branchCode branchName')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    ZohoClientMapping.countDocuments(filter),
  ]);

  return { mappings, total, pages: Math.ceil(total / limit) };
}

async function createClientMapping({ tradeNxtClientId, tradeNxtBranchId = null, zohoContactId, notes = '', userId }) {
  const organizationId = getOrgId();

  // Verify Zoho contact exists and is a customer
  const zohoContact = await ZohoContact.findOne({ organizationId, zohoContactId, contactType: 'customer' }).lean();
  if (!zohoContact) throw Object.assign(new Error('Zoho customer contact not found in imported master data.'), { statusCode: 404 });

  // Verify TradeNXT customer exists
  const customer = await Customer.findById(tradeNxtClientId).lean();
  if (!customer) throw Object.assign(new Error('TradeNXT customer not found.'), { statusCode: 404 });

  // Deactivate any existing active mapping for this entity+org
  await ZohoClientMapping.updateMany(
    { tradeNxtClientId, organizationId, status: 'active' },
    { status: 'inactive', updatedBy: userId }
  );

  const mapping = await ZohoClientMapping.create({
    tradeNxtClientId,
    tradeNxtBranchId: tradeNxtBranchId || null,
    organizationId,
    zohoContactId,
    zohoContactName: zohoContact.contactName || zohoContact.companyName,
    status: 'active',
    notes,
    createdBy: userId,
    updatedBy: userId,
  });

  return mapping;
}

async function updateClientMapping(mappingId, { zohoContactId, notes, userId }) {
  const organizationId = getOrgId();
  const mapping = await ZohoClientMapping.findOne({ _id: mappingId, organizationId });
  if (!mapping) throw Object.assign(new Error('Mapping not found.'), { statusCode: 404 });

  if (zohoContactId && zohoContactId !== mapping.zohoContactId) {
    const zohoContact = await ZohoContact.findOne({ organizationId, zohoContactId, contactType: 'customer' }).lean();
    if (!zohoContact) throw Object.assign(new Error('Zoho customer contact not found.'), { statusCode: 404 });
    mapping.zohoContactId = zohoContactId;
    mapping.zohoContactName = zohoContact.contactName || zohoContact.companyName;
  }
  if (notes !== undefined) mapping.notes = notes;
  mapping.updatedBy = userId;
  await mapping.save();
  return mapping;
}

async function removeClientMapping(mappingId, userId) {
  const organizationId = getOrgId();
  const mapping = await ZohoClientMapping.findOne({ _id: mappingId, organizationId });
  if (!mapping) throw Object.assign(new Error('Mapping not found.'), { statusCode: 404 });
  mapping.status = 'inactive';
  mapping.updatedBy = userId;
  await mapping.save();
  return mapping;
}

async function getClientMappingForInvoice(tradeNxtClientId) {
  const organizationId = getOrgId();
  return ZohoClientMapping.findOne({ tradeNxtClientId, organizationId, status: 'active' }).lean();
}

// ─── Vendor Mappings ──────────────────────────────────────────────────────────

async function getVendorMappings({ page = 1, limit = 20, status = 'active' } = {}) {
  const organizationId = getOrgId();
  const filter = { organizationId };
  if (status) filter.status = status;

  const [mappings, total] = await Promise.all([
    ZohoVendorMapping.find(filter)
      .populate('tradeNxtVendorId', 'companyName vendorCode gstin')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    ZohoVendorMapping.countDocuments(filter),
  ]);

  return { mappings, total, pages: Math.ceil(total / limit) };
}

async function createVendorMapping({ tradeNxtVendorId, zohoContactId, notes = '', userId }) {
  const organizationId = getOrgId();

  const zohoContact = await ZohoContact.findOne({ organizationId, zohoContactId, contactType: 'vendor' }).lean();
  if (!zohoContact) throw Object.assign(new Error('Zoho vendor contact not found in imported master data.'), { statusCode: 404 });

  const vendor = await Vendor.findById(tradeNxtVendorId).lean();
  if (!vendor) throw Object.assign(new Error('TradeNXT vendor not found.'), { statusCode: 404 });

  await ZohoVendorMapping.updateMany(
    { tradeNxtVendorId, organizationId, status: 'active' },
    { status: 'inactive', updatedBy: userId }
  );

  return ZohoVendorMapping.create({
    tradeNxtVendorId,
    organizationId,
    zohoContactId,
    zohoContactName: zohoContact.contactName || zohoContact.companyName,
    status: 'active',
    notes,
    createdBy: userId,
    updatedBy: userId,
  });
}

async function updateVendorMapping(mappingId, { zohoContactId, notes, userId }) {
  const organizationId = getOrgId();
  const mapping = await ZohoVendorMapping.findOne({ _id: mappingId, organizationId });
  if (!mapping) throw Object.assign(new Error('Mapping not found.'), { statusCode: 404 });

  if (zohoContactId && zohoContactId !== mapping.zohoContactId) {
    const zohoContact = await ZohoContact.findOne({ organizationId, zohoContactId, contactType: 'vendor' }).lean();
    if (!zohoContact) throw Object.assign(new Error('Zoho vendor contact not found.'), { statusCode: 404 });
    mapping.zohoContactId = zohoContactId;
    mapping.zohoContactName = zohoContact.contactName || zohoContact.companyName;
  }
  if (notes !== undefined) mapping.notes = notes;
  mapping.updatedBy = userId;
  await mapping.save();
  return mapping;
}

async function removeVendorMapping(mappingId, userId) {
  const organizationId = getOrgId();
  const mapping = await ZohoVendorMapping.findOne({ _id: mappingId, organizationId });
  if (!mapping) throw Object.assign(new Error('Mapping not found.'), { statusCode: 404 });
  mapping.status = 'inactive';
  mapping.updatedBy = userId;
  await mapping.save();
  return mapping;
}

async function getVendorMappingForInvoice(tradeNxtVendorId) {
  const organizationId = getOrgId();
  return ZohoVendorMapping.findOne({ tradeNxtVendorId, organizationId, status: 'active' }).lean();
}

// ─── Suggestions ──────────────────────────────────────────────────────────────

async function suggestClientMatches(tradeNxtClientId) {
  const organizationId = getOrgId();
  const customer = await Customer.findById(tradeNxtClientId).lean();
  if (!customer) return [];

  const orConditions = [];
  if (customer.gstin) orConditions.push({ gstNo: customer.gstin });
  if (customer.contactDetails?.email) orConditions.push({ email: customer.contactDetails.email });
  if (customer.companyName) orConditions.push({ companyName: new RegExp(customer.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });

  if (!orConditions.length) return [];

  return ZohoContact.find({ organizationId, contactType: 'customer', $or: orConditions })
    .select('zohoContactId contactName companyName email gstNo status')
    .limit(5)
    .lean();
}

async function suggestVendorMatches(tradeNxtVendorId) {
  const organizationId = getOrgId();
  const vendor = await Vendor.findById(tradeNxtVendorId).lean();
  if (!vendor) return [];

  const orConditions = [];
  if (vendor.gstin) orConditions.push({ gstNo: vendor.gstin });
  if (vendor.contactPerson?.email) orConditions.push({ email: vendor.contactPerson.email });
  if (vendor.companyName) orConditions.push({ companyName: new RegExp(vendor.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });

  if (!orConditions.length) return [];

  return ZohoContact.find({ organizationId, contactType: 'vendor', $or: orConditions })
    .select('zohoContactId contactName companyName email gstNo status')
    .limit(5)
    .lean();
}

module.exports = {
  getClientMappings, createClientMapping, updateClientMapping, removeClientMapping, getClientMappingForInvoice,
  getVendorMappings, createVendorMapping, updateVendorMapping, removeVendorMapping, getVendorMappingForInvoice,
  suggestClientMatches, suggestVendorMatches,
};
