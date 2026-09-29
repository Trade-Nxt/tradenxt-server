const axios = require('axios');

// ─── In-memory token cache ────────────────────────────────────────────────────
let _accessToken = null;
let _tokenExpiresAt = 0;

async function getAccessToken() {
  if (_accessToken && Date.now() < _tokenExpiresAt - 60_000) {
    return _accessToken;
  }

  const { ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN } = process.env;
  if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN) {
    throw new Error('Zoho credentials not configured in environment variables');
  }

  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: ZOHO_CLIENT_ID,
    client_secret: ZOHO_CLIENT_SECRET,
    refresh_token: ZOHO_REFRESH_TOKEN
  });

  const response = await axios.post(
    'https://accounts.zoho.in/oauth/v2/token',
    params.toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );

  if (!response.data.access_token) {
    throw new Error(`Zoho token refresh failed: ${JSON.stringify(response.data)}`);
  }

  _accessToken = response.data.access_token;
  _tokenExpiresAt = Date.now() + (response.data.expires_in || 3600) * 1000;

  return _accessToken;
}

async function zohoRequest(method, path, data = null) {
  const token = await getAccessToken();
  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId) throw new Error('ZOHO_ORG_ID not configured');

  const url = `https://www.zohoapis.in/books/v3${path}?organization_id=${orgId}`;

  const config = {
    method,
    url,
    headers: {
      Authorization: `Zoho-oauthtoken ${token}`,
      'Content-Type': 'application/json'
    }
  };
  if (data) config.data = data;

  const response = await axios(config);

  if (response.data.code !== 0) {
    throw new Error(`Zoho API error [${response.data.code}]: ${response.data.message}`);
  }

  return response.data;
}

// ─── Customer Contact ─────────────────────────────────────────────────────────

async function createCustomerContact(customer) {
  const billing = customer.billToAddress || {};
  const contact = customer.contactDetails || {};

  const payload = {
    contact_name: customer.companyName,
    contact_type: 'customer',
    customer_sub_type: 'business',
    gstin: customer.gstin || customer.gstNumber || '',
    pan_no: customer.panNumber || '',
    payment_terms: mapPaymentTerms(customer.settings?.paymentTerms),
    billing_address: {
      address: billing.addressLine1 || '',
      street2: billing.addressLine2 || '',
      city: billing.city || '',
      state: billing.state || '',
      zip: billing.pincode || '',
      country: billing.country || 'India'
    },
    contact_persons: [{
      first_name: contact.primaryContact || customer.companyName,
      email: contact.email || '',
      phone: contact.phone || '',
      is_primary_contact: true
    }]
  };

  const result = await zohoRequest('POST', '/contacts', payload);
  return result.contact;
}

// ─── Vendor Contact ───────────────────────────────────────────────────────────

async function createVendorContact(vendor) {
  const address = vendor.address || {};
  const contactPerson = vendor.contactPerson || {};

  const payload = {
    contact_name: vendor.companyName,
    contact_type: 'vendor',
    customer_sub_type: 'business',
    gstin: vendor.gstin || '',
    pan_no: vendor.pan || '',
    payment_terms: mapPaymentTerms(vendor.paymentTerms),
    billing_address: {
      address: address.addressLine1 || '',
      city: address.city || '',
      state: address.state || '',
      zip: address.pincode || '',
      country: address.country || 'India'
    },
    contact_persons: [{
      first_name: contactPerson.name || vendor.companyName,
      email: contactPerson.email || '',
      phone: contactPerson.phone || '',
      is_primary_contact: true
    }]
  };

  const result = await zohoRequest('POST', '/contacts', payload);
  return result.contact;
}

// ─── Sales Invoice ────────────────────────────────────────────────────────────

async function createSalesInvoice(invoice, zohoCustomerId) {
  const payload = {
    customer_id: zohoCustomerId,
    invoice_number: invoice.invoiceNumber,
    date: formatDate(invoice.invoiceDate),
    due_date: formatDate(invoice.dueDate),
    payment_terms: mapPaymentTerms(invoice.paymentTerms),
    notes: invoice.notes || '',
    line_items: (invoice.items || []).map(item => ({
      name: item.name || 'Item',
      description: item.sku || '',
      quantity: item.quantity || 1,
      rate: item.unitPrice || 0,
      tax_percentage: item.gstRate || 0,
      hsn_or_sac: item.hsnCode || item.sku || ''
    }))
  };

  const result = await zohoRequest('POST', '/invoices', payload);
  return result.invoice;
}

// ─── Vendor Bill ──────────────────────────────────────────────────────────────

async function createVendorBill(invoice, zohoVendorId) {
  const payload = {
    vendor_id: zohoVendorId,
    bill_number: invoice.invoiceNumber,
    date: formatDate(invoice.invoiceDate),
    due_date: formatDate(invoice.dueDate),
    notes: invoice.notes || '',
    line_items: (invoice.items || []).map(item => ({
      name: item.name || 'Item',
      description: item.sku || '',
      quantity: item.quantity || 1,
      rate: item.unitPrice || 0,
      tax_percentage: item.gstRate || 0,
      hsn_or_sac: item.hsnCode || item.sku || ''
    }))
  };

  const result = await zohoRequest('POST', '/bills', payload);
  return result.bill;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(date) {
  if (!date) return new Date().toISOString().slice(0, 10);
  return new Date(date).toISOString().slice(0, 10);
}

function mapPaymentTerms(terms) {
  const map = {
    'net_15': 15, 'Net 15': 15,
    'net_30': 30, 'Net 30': 30,
    'net_45': 45, 'Net 45': 45,
    'net_60': 60, 'Net 60': 60,
    'advance': 0, 'immediate': 0, 'Immediate': 0
  };
  return map[terms] ?? 30;
}

module.exports = { createCustomerContact, createVendorContact, createSalesInvoice, createVendorBill };
