const mongoose = require('mongoose');

// Imported Zoho Books contacts (customers and vendors).
// Zoho is the source of truth — do not edit these from TradeNXT.
const zohoContactSchema = new mongoose.Schema({
  organizationId: { type: String, required: true, index: true },
  zohoContactId: { type: String, required: true },
  contactType: { type: String, enum: ['customer', 'vendor'], required: true },

  // Core identity
  contactName: { type: String, default: '' },
  companyName: { type: String, default: '' },
  contactNumber: { type: String, default: '' },
  customerSubType: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  mobile: { type: String, default: '' },
  website: { type: String, default: '' },

  // GST / Tax
  gstNo: { type: String, default: '' },
  gstTreatment: { type: String, default: '' },
  taxTreatment: { type: String, default: '' },
  placeOfContact: { type: String, default: '' },

  // Financial
  currencyId: { type: String, default: '' },
  currencyCode: { type: String, default: '' },
  paymentTerms: { type: Number, default: null },
  paymentTermsLabel: { type: String, default: '' },
  creditLimit: { type: Number, default: 0 },
  // outstanding_receivable_amount for customers, outstanding_payable_amount for vendors
  outstandingAmount: { type: Number, default: 0 },

  // Addresses
  billingAddress: {
    attention: { type: String, default: '' },
    address: { type: String, default: '' },
    street2: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    zip: { type: String, default: '' },
    country: { type: String, default: '' },
    phone: { type: String, default: '' },
    fax: { type: String, default: '' },
  },
  shippingAddress: {
    attention: { type: String, default: '' },
    address: { type: String, default: '' },
    street2: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    zip: { type: String, default: '' },
    country: { type: String, default: '' },
    phone: { type: String, default: '' },
    fax: { type: String, default: '' },
  },

  // Contact persons
  contactPersons: [{
    contactPersonId: String,
    salutation: String,
    firstName: String,
    lastName: String,
    email: String,
    phone: String,
    mobile: String,
    designation: String,
    isPrimaryContact: Boolean,
  }],

  // Status
  status: { type: String, default: 'active' }, // active | inactive
  isActive: { type: Boolean, default: true },

  // Zoho timestamps
  zohoCreatedTime: { type: Date, default: null },
  zohoLastModifiedTime: { type: Date, default: null },

  // Custom fields from Zoho (raw array)
  customFields: { type: mongoose.Schema.Types.Mixed, default: [] },

  // Sync metadata
  lastSyncedAt: { type: Date, default: null },
}, { timestamps: true });

// Unique per org + zoho contact id
zohoContactSchema.index({ organizationId: 1, zohoContactId: 1 }, { unique: true });
zohoContactSchema.index({ organizationId: 1, contactType: 1 });
zohoContactSchema.index({ organizationId: 1, gstNo: 1 });
zohoContactSchema.index({ contactName: 'text', companyName: 'text', email: 'text' });

module.exports = mongoose.model('ZohoContact', zohoContactSchema);
