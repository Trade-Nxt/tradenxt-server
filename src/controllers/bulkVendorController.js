const XLSX = require('xlsx');
const multer = require('multer');
const Vendor = require('../models/Vendor');
const User = require('../models/User');
const { USER_ROLES } = require('../config/constants');
const { createDefaultVendorMapping } = require('../services/vendorMappingService');

// ── multer instance for xlsx/csv only (memory storage) ──────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'application/csv',
    ];
    const extOk = /\.(xlsx|csv)$/i.test(file.originalname);
    if (allowed.includes(file.mimetype) || extOk) return cb(null, true);
    cb(new Error('Only .xlsx and .csv files are allowed'));
  },
  limits: { fileSize: 10 * 1024 * 1024 },
});
exports.uploadMiddleware = upload.single('file');

// ── Constants ────────────────────────────────────────────────────────────────
const TEMPLATE_HEADERS = [
  'companyName', 'brandName', 'gstNumber', 'panNumber',
  'primaryContact', 'email', 'phone', 'alternatePhone',
  'regStreet', 'regCity', 'regState', 'regPincode', 'regCountry',
  'whStreet', 'whCity', 'whState', 'whPincode', 'whCountry',
  'accountHolderName', 'accountNumber', 'confirmAccountNumber', 'ifscCode', 'bankName', 'branch', 'accountType',
  'creditDays', 'preferredDeliveryDays', 'portalAccess', 'isActive',
];

const EXAMPLE_ROW = {
  companyName: 'Acme Supplies Pvt Ltd',
  brandName: 'AcmePro',
  gstNumber: '27AABCU9603R1ZX',
  panNumber: 'AABCU9603R',
  primaryContact: 'Rajesh Kumar',
  email: 'rajesh@acmesupplies.com',
  phone: '9876543210',
  alternatePhone: '9123456780',
  regStreet: '12 Industrial Area, Phase 2',
  regCity: 'Mumbai',
  regState: 'Maharashtra',
  regPincode: '400001',
  regCountry: 'India',
  whStreet: '',
  whCity: '',
  whState: '',
  whPincode: '',
  whCountry: '',
  accountHolderName: 'Acme Supplies Pvt Ltd',
  accountNumber: '123456789012',
  confirmAccountNumber: '123456789012',
  ifscCode: 'SBIN0001234',
  bankName: 'State Bank of India',
  branch: 'Andheri West',
  accountType: 'current',
  creditDays: 30,
  preferredDeliveryDays: 'Mon,Tue,Wed,Thu,Fri',
  portalAccess: 'FALSE',
  isActive: 'TRUE',
};

const INDIAN_STATES = new Set([
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
]);

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
const VALID_DELIVERY_DAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

// ── mapRowToVendorPayload ────────────────────────────────────────────────────
// Explicit, isolated mapping from flat spreadsheet row → nested vendor payload.
// This is the ONLY place flat→nested transformation happens.
function mapRowToVendorPayload(row) {
  const str = (v) => String(v ?? '').trim();
  const boolField = (v, defaultVal) => {
    const s = str(v).toUpperCase();
    if (s === 'TRUE') return true;
    if (s === 'FALSE') return false;
    return defaultVal;
  };

  // Warehouse auto-fill: all 4 blank → copy registered
  const whStreet = str(row.whStreet);
  const whCity = str(row.whCity);
  const whState = str(row.whState);
  const whPincode = str(row.whPincode);
  const whFilled = [whStreet, whCity, whState, whPincode].filter(Boolean).length;
  const warehouseAddress = whFilled === 0
    ? { street: str(row.regStreet), city: str(row.regCity), state: str(row.regState), pincode: str(row.regPincode), country: str(row.regCountry) || 'India' }
    : { street: whStreet, city: whCity, state: whState, pincode: whPincode, country: str(row.whCountry) || 'India' };

  // preferredDeliveryDays: parse comma-separated string or array
  let preferredDeliveryDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const rawDays = str(row.preferredDeliveryDays);
  if (rawDays) {
    preferredDeliveryDays = rawDays.split(',').map(d => d.trim()).filter(Boolean);
  }

  // creditDays
  const rawCredit = str(row.creditDays);
  const creditDays = rawCredit !== '' ? parseInt(rawCredit, 10) : 30;

  return {
    companyName: str(row.companyName),
    brandName: str(row.brandName) || null,
    gstNumber: str(row.gstNumber) || undefined,
    panNumber: str(row.panNumber) || undefined,
    contactDetails: {
      primaryContact: str(row.primaryContact),
      email: str(row.email),
      phone: str(row.phone),
      alternatePhone: str(row.alternatePhone) || undefined,
    },
    addresses: {
      registered: {
        street: str(row.regStreet),
        city: str(row.regCity),
        state: str(row.regState),
        pincode: str(row.regPincode),
        country: str(row.regCountry) || 'India',
      },
      warehouse: warehouseAddress,
    },
    bankDetails: {
      accountHolderName: str(row.accountHolderName),
      accountNumber: str(row.accountNumber),
      confirmAccountNumber: str(row.confirmAccountNumber),
      ifscCode: str(row.ifscCode).toUpperCase(),
      bankName: str(row.bankName),
      branch: str(row.branch),
      accountType: str(row.accountType).toLowerCase() || 'current',
    },
    settings: {
      creditDays: isNaN(creditDays) ? 30 : creditDays,
      preferredDeliveryDays,
      portalAccess: boolField(row.portalAccess, false),
      isActive: boolField(row.isActive, true),
    },
    _whFilled: whFilled, // internal flag for partial warehouse validation
  };
}

// ── validateRow ──────────────────────────────────────────────────────────────
function validateRow(payload, rowNum, existingGstins, existingPans) {
  const errors = [];
  const { companyName, gstNumber, panNumber, contactDetails, addresses, bankDetails, settings, _whFilled } = payload;

  // companyName
  if (!companyName) errors.push('companyName is required');

  // gstNumber uniqueness (format checked only if present)
  if (gstNumber) {
    if (!GSTIN_REGEX.test(gstNumber.toUpperCase())) errors.push(`gstNumber "${gstNumber}" is invalid (expected format: 22AAAAA0000A1Z5)`);
    else if (existingGstins.has(gstNumber.toUpperCase())) errors.push(`gstNumber "${gstNumber}" already exists`);
  }

  // panNumber uniqueness
  if (panNumber) {
    if (existingPans.has(panNumber.toUpperCase())) errors.push(`panNumber "${panNumber}" already exists`);
  }

  // contactDetails
  if (!contactDetails.email) errors.push('email is required');
  else if (!EMAIL_REGEX.test(contactDetails.email)) errors.push(`email "${contactDetails.email}" is invalid`);
  if (!contactDetails.phone) errors.push('phone is required');
  else if (!/^[0-9]{10}$/.test(contactDetails.phone)) errors.push('phone must be exactly 10 digits');
  if (contactDetails.alternatePhone && !/^[0-9]{10}$/.test(contactDetails.alternatePhone)) errors.push('alternatePhone must be exactly 10 digits');

  // registered address
  const reg = addresses.registered;
  if (!reg.street) errors.push('regStreet is required');
  if (!reg.city) errors.push('regCity is required');
  if (!reg.state) errors.push('regState is required');
  else if (!INDIAN_STATES.has(reg.state)) errors.push(`regState "${reg.state}" is not a valid Indian state`);
  if (!reg.pincode) errors.push('regPincode is required');
  else if (!PINCODE_REGEX.test(reg.pincode)) errors.push('regPincode must be exactly 6 digits');

  // warehouse partial fill check
  if (_whFilled > 0 && _whFilled < 4) {
    errors.push('Incomplete warehouse address — fill all warehouse fields (whStreet, whCity, whState, whPincode) or leave all blank');
  }
  // if warehouse was filled, validate state
  if (_whFilled === 4) {
    const wh = addresses.warehouse;
    if (wh.state && !INDIAN_STATES.has(wh.state)) errors.push(`whState "${wh.state}" is not a valid Indian state`);
    if (wh.pincode && !PINCODE_REGEX.test(wh.pincode)) errors.push('whPincode must be exactly 6 digits');
  }

  // bankDetails
  const bd = bankDetails;
  if (!bd.accountHolderName) errors.push('accountHolderName is required');
  if (!bd.accountNumber) errors.push('accountNumber is required');
  else if (!/^[0-9]{9,18}$/.test(bd.accountNumber)) errors.push('accountNumber must be 9–18 digits');
  if (!bd.confirmAccountNumber) errors.push('confirmAccountNumber is required');
  else if (bd.accountNumber && bd.confirmAccountNumber !== bd.accountNumber) errors.push('Account number mismatch');
  if (!bd.ifscCode) errors.push('ifscCode is required');
  else if (!IFSC_REGEX.test(bd.ifscCode)) errors.push(`ifscCode "${bd.ifscCode}" is invalid (expected format: SBIN0001234)`);
  if (!bd.bankName) errors.push('bankName is required');
  if (!bd.branch) errors.push('branch is required');
  if (!['savings', 'current'].includes(bd.accountType)) errors.push(`accountType must be "savings" or "current", got "${bd.accountType}"`);

  // settings
  const s = settings;
  if (isNaN(s.creditDays) || s.creditDays < 0 || s.creditDays > 120) errors.push('creditDays must be an integer between 0 and 120');
  for (const d of s.preferredDeliveryDays) {
    if (!VALID_DELIVERY_DAYS.has(d)) errors.push(`preferredDeliveryDays contains invalid value "${d}" (allowed: Mon,Tue,Wed,Thu,Fri,Sat)`);
  }

  return errors;
}

// ── parseFile ────────────────────────────────────────────────────────────────
function parseFile(buffer, originalname) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  return rows;
}

// ── generateTradeNXTUsername (mirrors vendorController) ─────────────────────
async function generateTradeNXTUsername() {
  let count = await User.countDocuments({ vendorClientId: null, userType: 'vendor' });
  let candidate = `tradenxt-ven-${String(count + 1).padStart(8, '0')}`;
  while (await User.exists({ username: candidate })) {
    count++;
    candidate = `tradenxt-ven-${String(count + 1).padStart(8, '0')}`;
  }
  return candidate;
}

// ── createSingleVendor ───────────────────────────────────────────────────────
// Replicates the exact logic of createVendor in vendorController.js.
// Called per-row during import — same DB writes, same user creation, same status logic.
async function createSingleVendor(payload) {
  const { companyName, brandName, gstNumber, panNumber, contactDetails, bankDetails, addresses, settings } = payload;

  const vendorPayload = {
    companyName,
    brandName: brandName || null,
    gstin: gstNumber || undefined,
    pan: panNumber || undefined,
    contactPerson: {
      name: contactDetails?.primaryContact || '',
      email: contactDetails?.email || '',
      phone: contactDetails?.phone || '',
    },
    secondaryContact: {
      phone: contactDetails?.alternatePhone || '',
    },
    bankDetails: {
      accountName: bankDetails?.accountHolderName || '',
      accountNumber: bankDetails?.accountNumber || '',
      ifscCode: bankDetails?.ifscCode || '',
      bankName: bankDetails?.bankName || '',
      branch: bankDetails?.branch || '',
      accountType: bankDetails?.accountType || 'current',
    },
    address: {
      addressLine1: addresses?.registered?.street || '',
      city: addresses?.registered?.city || '',
      state: addresses?.registered?.state || '',
      pincode: addresses?.registered?.pincode || '',
      country: addresses?.registered?.country || 'India',
    },
    warehouseAddress: {
      addressLine1: addresses?.warehouse?.street || '',
      city: addresses?.warehouse?.city || '',
      state: addresses?.warehouse?.state || '',
      pincode: addresses?.warehouse?.pincode || '',
      country: addresses?.warehouse?.country || 'India',
    },
    categories: [],
    paymentTerms: 'net_30',
    creditDays: settings?.creditDays ?? 30,
    preferredDeliveryDays: settings?.preferredDeliveryDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    isActive: settings?.isActive !== false,
    status: settings?.isActive !== false ? 'active' : 'created',
    portalAccess: settings?.portalAccess || false,
    leadTimeDays: 7,
    ownerType: 'tradenxt',
    ownerClientId: null,
  };

  const vendor = new Vendor(vendorPayload);
  await vendor.save();

  try {
    await createDefaultVendorMapping(vendor._id, 7);
  } catch (e) {
    console.error('[BulkVendor] VendorMapping failed (non-fatal):', e.message);
  }

  let username = null;
  try {
    username = await generateTradeNXTUsername();
    const nameParts = (contactDetails?.primaryContact || 'Vendor User').split(' ');
    const user = new User({
      username,
      email: contactDetails?.email ? contactDetails.email.toLowerCase().trim() : undefined,
      firstName: nameParts[0] || 'Vendor',
      lastName: nameParts.slice(1).join(' ') || 'User',
      phone: contactDetails?.phone || '',
      role: USER_ROLES.VENDOR,
      userType: 'vendor',
      vendorId: vendor._id,
      vendorClientId: null,
      isActive: true,
    });
    await user.save();
  } catch (e) {
    console.error('[BulkVendor] User creation failed (non-fatal):', e.message);
  }

  return { vendor, username };
}

// ── GET /vendors/bulk/template ───────────────────────────────────────────────
exports.downloadTemplate = (req, res) => {
  const ws = XLSX.utils.json_to_sheet([EXAMPLE_ROW], { header: TEMPLATE_HEADERS });
  ws['!cols'] = TEMPLATE_HEADERS.map(h => ({ wch: Math.max(h.length + 4, 18) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Vendors');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="vendor_bulk_template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
};

// ── POST /vendors/bulk/validate ──────────────────────────────────────────────
exports.validateBulkVendors = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    const rows = parseFile(req.file.buffer, req.file.originalname);
    if (rows.length === 0) return res.status(400).json({ success: false, error: 'File contains no data rows' });
    if (rows.length > 500) return res.status(400).json({ success: false, error: 'Maximum 500 vendors per file' });

    // Pre-load existing GST/PAN for uniqueness checks
    const existingVendors = await Vendor.find({}, 'gstin pan').lean();
    const existingGstins = new Set(existingVendors.map(v => v.gstin).filter(Boolean).map(g => g.toUpperCase()));
    const existingPans = new Set(existingVendors.map(v => v.pan).filter(Boolean).map(p => p.toUpperCase()));

    // Track GST/PAN seen within this batch to catch intra-file duplicates
    const batchGstins = new Set();
    const batchPans = new Set();

    const results = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2; // row 1 = header
      const payload = mapRowToVendorPayload(rows[i]);
      const errors = validateRow(payload, rowNum, existingGstins, existingPans);

      // Intra-file duplicate GST check
      if (payload.gstNumber && !errors.some(e => e.includes('gstNumber'))) {
        const gstUp = payload.gstNumber.toUpperCase();
        if (batchGstins.has(gstUp)) errors.push(`gstNumber "${payload.gstNumber}" is duplicated within this file`);
        else batchGstins.add(gstUp);
      }

      // Intra-file duplicate PAN check
      if (payload.panNumber && !errors.some(e => e.includes('panNumber'))) {
        const panUp = payload.panNumber.toUpperCase();
        if (batchPans.has(panUp)) errors.push(`panNumber "${payload.panNumber}" is duplicated within this file`);
        else batchPans.add(panUp);
      }

      results.push({
        row: rowNum,
        companyName: payload.companyName || `(row ${rowNum})`,
        status: errors.length === 0 ? 'valid' : 'invalid',
        errors: errors.length > 0 ? errors : undefined,
      });
    }

    const validCount = results.filter(r => r.status === 'valid').length;
    const invalidCount = results.filter(r => r.status === 'invalid').length;

    res.json({
      success: true,
      summary: { total: rows.length, valid: validCount, invalid: invalidCount },
      results,
    });
  } catch (err) {
    console.error('[BulkVendor] validate error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
};

// ── POST /vendors/bulk/import ────────────────────────────────────────────────
exports.importBulkVendors = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    const rows = parseFile(req.file.buffer, req.file.originalname);
    if (rows.length === 0) return res.status(400).json({ success: false, error: 'File contains no data rows' });
    if (rows.length > 500) return res.status(400).json({ success: false, error: 'Maximum 500 vendors per file' });

    const existingVendors = await Vendor.find({}, 'gstin pan').lean();
    const existingGstins = new Set(existingVendors.map(v => v.gstin).filter(Boolean).map(g => g.toUpperCase()));
    const existingPans = new Set(existingVendors.map(v => v.pan).filter(Boolean).map(p => p.toUpperCase()));

    const batchGstins = new Set();
    const batchPans = new Set();

    const output = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2;
      const payload = mapRowToVendorPayload(rows[i]);
      const errors = validateRow(payload, rowNum, existingGstins, existingPans);

      if (payload.gstNumber && !errors.some(e => e.includes('gstNumber'))) {
        const gstUp = payload.gstNumber.toUpperCase();
        if (batchGstins.has(gstUp)) errors.push(`gstNumber "${payload.gstNumber}" is duplicated within this file`);
        else batchGstins.add(gstUp);
      }
      if (payload.panNumber && !errors.some(e => e.includes('panNumber'))) {
        const panUp = payload.panNumber.toUpperCase();
        if (batchPans.has(panUp)) errors.push(`panNumber "${payload.panNumber}" is duplicated within this file`);
        else batchPans.add(panUp);
      }

      if (errors.length > 0) {
        output.push({ row: rowNum, companyName: payload.companyName || `(row ${rowNum})`, status: 'failed', errors });
        continue;
      }

      try {
        const { vendor, username } = await createSingleVendor(payload);

        // Add to in-memory sets so subsequent rows in same batch see this vendor's GST/PAN
        if (payload.gstNumber) existingGstins.add(payload.gstNumber.toUpperCase());
        if (payload.panNumber) existingPans.add(payload.panNumber.toUpperCase());

        output.push({
          row: rowNum,
          companyName: vendor.companyName,
          status: 'success',
          vendorCode: vendor.vendorCode,
          vendorId: vendor._id,
          username,
        });
      } catch (err) {
        output.push({
          row: rowNum,
          companyName: payload.companyName || `(row ${rowNum})`,
          status: 'failed',
          errors: [err.message],
        });
      }
    }

    const created = output.filter(r => r.status === 'success').length;
    const failed = output.filter(r => r.status === 'failed').length;

    console.log(`[BulkVendor] import by admin ${req.user?._id} at ${new Date().toISOString()} — total: ${rows.length}, created: ${created}, failed: ${failed}`);

    res.json({
      success: true,
      summary: { total: rows.length, created, failed },
      results: output,
    });
  } catch (err) {
    console.error('[BulkVendor] import error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
};
