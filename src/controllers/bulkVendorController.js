const multer = require('multer');
const XLSX = require('xlsx');
const Vendor = require('../models/Vendor');
const User = require('../models/User');
const { createDefaultVendorMapping } = require('../services/vendorMappingService');
const { USER_ROLES } = require('../config/constants');

// ─── Multer (memory storage) ──────────────────────────────────────────────────
const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(xlsx|csv)$/i.test(file.originalname);
    cb(ok ? null : new Error('Only .xlsx and .csv files are allowed'), ok);
  },
}).single('file');

// ─── Constants ────────────────────────────────────────────────────────────────
const INDIAN_STATES = new Set([
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat',
  'Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh',
  'Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab',
  'Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh',
  'Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir',
  'Ladakh','Lakshadweep','Puducherry',
]);

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const IFSC_RE  = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_RE   = /^[1-9][0-9]{5}$/;

const TEMPLATE_HEADERS = [
  'companyName','brandName','gstin','pan',
  'contactName','contactEmail','contactPhone','contactDesignation','secondaryPhone',
  'regAddressLine1','regCity','regState','regPincode',
  'whAddressLine1','whCity','whState','whPincode',
  'bankAccountName','bankAccountNumber','bankIfscCode','bankName','bankBranch','bankAccountType',
  'creditDays','isActive','portalAccess',
];

// ─── Template Download ────────────────────────────────────────────────────────
exports.downloadTemplate = (req, res) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS]);
  XLSX.utils.book_append_sheet(wb, ws, 'Vendors');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="vendor_bulk_template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
};

// ─── Parse uploaded file → array of row objects ───────────────────────────────
function parseFile(file) {
  const wb = XLSX.read(file.buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { defval: '' });
}

// ─── Map flat row → vendor payload ───────────────────────────────────────────
function mapRowToVendorPayload(row) {
  const bool = (v, def) => {
    if (v === '' || v === undefined || v === null) return def;
    return String(v).toLowerCase() === 'true' || v === true || v === 1 || v === '1';
  };
  const str = (v) => String(v ?? '').trim();

  const isActive = bool(row.isActive, true);
  return {
    companyName: str(row.companyName),
    brandName: str(row.brandName) || null,
    gstin: str(row.gstin) || undefined,
    pan: str(row.pan) || undefined,
    contactPerson: {
      name: str(row.contactName),
      email: str(row.contactEmail),
      phone: str(row.contactPhone),
      designation: str(row.contactDesignation),
    },
    secondaryContact: { phone: str(row.secondaryPhone) },
    address: {
      addressLine1: str(row.regAddressLine1),
      city: str(row.regCity),
      state: str(row.regState),
      pincode: str(row.regPincode),
      country: 'India',
    },
    warehouseAddress: {
      addressLine1: str(row.whAddressLine1),
      city: str(row.whCity),
      state: str(row.whState),
      pincode: str(row.whPincode),
      country: 'India',
    },
    bankDetails: {
      accountName: str(row.bankAccountName),
      accountNumber: str(row.bankAccountNumber),
      ifscCode: str(row.bankIfscCode),
      bankName: str(row.bankName),
      branch: str(row.bankBranch),
      accountType: str(row.bankAccountType) || 'current',
    },
    creditDays: parseInt(row.creditDays) || 30,
    isActive,
    status: isActive ? 'active' : 'created',
    portalAccess: bool(row.portalAccess, false),
    ownerType: 'tradenxt',
    ownerClientId: null,
    preferredDeliveryDays: ['Mon','Tue','Wed','Thu','Fri'],
    paymentTerms: 'net_30',
    leadTimeDays: 7,
  };
}

// ─── Validate a single row ────────────────────────────────────────────────────
function validateRow(row, rowIndex, seenGstin, seenPan) {
  const errors = [];
  const str = (v) => String(v ?? '').trim();

  if (!str(row.companyName)) errors.push('companyName is required');

  const gstin = str(row.gstin).toUpperCase();
  if (gstin) {
    if (!GSTIN_RE.test(gstin)) errors.push('Invalid GSTIN format');
    else if (seenGstin.has(gstin)) errors.push(`Duplicate GSTIN in file: ${gstin}`);
    else seenGstin.add(gstin);
  }

  const pan = str(row.pan).toUpperCase();
  if (pan) {
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) errors.push('Invalid PAN format');
    else if (seenPan.has(pan)) errors.push(`Duplicate PAN in file: ${pan}`);
    else seenPan.add(pan);
  }

  const email = str(row.contactEmail);
  if (email && !EMAIL_RE.test(email)) errors.push('Invalid contact email');

  const phone = str(row.contactPhone);
  if (phone && !/^[6-9]\d{9}$/.test(phone)) errors.push('Invalid contact phone (10 digits, starts 6-9)');

  const regState = str(row.regState);
  if (regState && !INDIAN_STATES.has(regState)) errors.push(`Invalid registered state: ${regState}`);

  const regPin = str(row.regPincode);
  if (regPin && !PIN_RE.test(regPin)) errors.push('Invalid registered pincode');

  const whState = str(row.whState);
  if (whState && !INDIAN_STATES.has(whState)) errors.push(`Invalid warehouse state: ${whState}`);

  const whPin = str(row.whPincode);
  if (whPin && !PIN_RE.test(whPin)) errors.push('Invalid warehouse pincode');

  const ifsc = str(row.bankIfscCode).toUpperCase();
  if (ifsc && !IFSC_RE.test(ifsc)) errors.push('Invalid IFSC code format');

  const accountType = str(row.bankAccountType).toLowerCase();
  if (accountType && !['current','savings',''].includes(accountType)) errors.push('bankAccountType must be current or savings');

  return errors;
}

// ─── Validate endpoint (no DB writes) ────────────────────────────────────────
exports.validateBulkVendors = (req, res) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, error: err.message });
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    let rows;
    try { rows = parseFile(req.file); } catch (e) {
      return res.status(400).json({ success: false, error: 'Failed to parse file: ' + e.message });
    }

    if (!rows.length) return res.status(400).json({ success: false, error: 'File is empty' });
    if (rows.length > 500) return res.status(400).json({ success: false, error: 'Maximum 500 rows allowed' });

    // Check DB for existing GSTIN/PAN conflicts
    const gstins = rows.map(r => String(r.gstin ?? '').trim().toUpperCase()).filter(Boolean);
    const pans   = rows.map(r => String(r.pan ?? '').trim().toUpperCase()).filter(Boolean);
    const [existingGst, existingPan] = await Promise.all([
      gstins.length ? Vendor.find({ gstin: { $in: gstins } }).select('gstin').lean() : [],
      pans.length   ? Vendor.find({ pan:   { $in: pans   } }).select('pan').lean()   : [],
    ]);
    const dbGstins = new Set(existingGst.map(v => v.gstin));
    const dbPans   = new Set(existingPan.map(v => v.pan));

    const seenGstin = new Set();
    const seenPan   = new Set();
    const results = rows.map((row, i) => {
      const rowErrors = validateRow(row, i, seenGstin, seenPan);
      const gstin = String(row.gstin ?? '').trim().toUpperCase();
      const pan   = String(row.pan   ?? '').trim().toUpperCase();
      if (gstin && dbGstins.has(gstin)) rowErrors.push(`GSTIN ${gstin} already exists in database`);
      if (pan   && dbPans.has(pan))     rowErrors.push(`PAN ${pan} already exists in database`);
      return { row: i + 1, companyName: String(row.companyName ?? ''), errors: rowErrors, valid: rowErrors.length === 0 };
    });

    const validCount   = results.filter(r => r.valid).length;
    const invalidCount = results.filter(r => !r.valid).length;
    res.json({ success: true, data: { total: rows.length, valid: validCount, invalid: invalidCount, results } });
  });
};

// ─── Generate TradeNXT username ───────────────────────────────────────────────
const generateTradeNXTUsername = async () => {
  let count = await User.countDocuments({ vendorClientId: null, userType: 'vendor' });
  let candidate = `tradenxt-ven-${String(count + 1).padStart(8, '0')}`;
  while (await User.exists({ username: candidate })) {
    count++;
    candidate = `tradenxt-ven-${String(count + 1).padStart(8, '0')}`;
  }
  return candidate;
};

// ─── Create a single vendor (mirrors createVendor logic) ─────────────────────
async function createSingleVendor(payload) {
  const vendor = new Vendor(payload);
  await vendor.save();

  try { await createDefaultVendorMapping(vendor._id, payload.leadTimeDays || 7); }
  catch (e) { console.error('[BulkVendor] Mapping failed (non-fatal):', e.message); }

  let username = null;
  try {
    username = await generateTradeNXTUsername();
    const nameParts = (payload.contactPerson?.name || 'Vendor User').split(' ');
    const user = new User({
      username,
      email: payload.contactPerson?.email ? payload.contactPerson.email.toLowerCase().trim() : undefined,
      firstName: nameParts[0] || 'Vendor',
      lastName: nameParts.slice(1).join(' ') || 'User',
      phone: payload.contactPerson?.phone || '',
      role: USER_ROLES.VENDOR,
      userType: 'vendor',
      vendorId: vendor._id,
      vendorClientId: null,
      isActive: true,
    });
    await user.save();
  } catch (e) { console.error('[BulkVendor] User creation failed (non-fatal):', e.message); }

  return { vendor, username };
}

// ─── Import endpoint (writes to DB) ──────────────────────────────────────────
exports.importBulkVendors = (req, res) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, error: err.message });
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    let rows;
    try { rows = parseFile(req.file); } catch (e) {
      return res.status(400).json({ success: false, error: 'Failed to parse file: ' + e.message });
    }

    if (!rows.length) return res.status(400).json({ success: false, error: 'File is empty' });
    if (rows.length > 500) return res.status(400).json({ success: false, error: 'Maximum 500 rows allowed' });

    const seenGstin = new Set();
    const seenPan   = new Set();
    const results   = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowErrors = validateRow(row, i, seenGstin, seenPan);
      if (rowErrors.length) {
        results.push({ row: i + 1, companyName: String(row.companyName ?? ''), status: 'skipped', errors: rowErrors });
        continue;
      }
      try {
        const payload = mapRowToVendorPayload(row);
        const { vendor, username } = await createSingleVendor(payload);
        results.push({ row: i + 1, companyName: payload.companyName, status: 'success', vendorCode: vendor.vendorCode, username });
      } catch (e) {
        results.push({ row: i + 1, companyName: String(row.companyName ?? ''), status: 'error', error: e.message });
      }
    }

    const created = results.filter(r => r.status === 'success').length;
    const failed  = results.filter(r => r.status !== 'success').length;
    res.json({ success: true, data: { total: rows.length, created, failed, results } });
  });
};
