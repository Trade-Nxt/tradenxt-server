/**
 * Price Discovery integration controller.
 *
 * The endpoints the separate price-discovery service calls over HTTP. It is
 * a thin, anonymous, price-aware seam onto data this server already owns —
 * it reuses the existing Product / Category / Customer models and adds no
 * new collections. Nothing here modifies existing behaviour; these are
 * additional read/compute endpoints behind the service-JWT.
 *
 * Contract (matches tradenxt-price-discovery/src/services/tradenxtClient.ts):
 *   GET  /products              -> Product[]   (PRICE-LESS, anonymous browse)
 *   GET  /categories            -> string[]
 *   POST /pricing/calculate     -> { lines, subtotal, totalGst, grandTotal, currency }
 *   POST /customers/ensure-lead -> { id, email }
 *
 * The public catalogue is deliberately price-less: exact prices only leave
 * the server later, inside the emailed PDF, after the buyer verifies OTP.
 * The pricing endpoint is the one place prices are returned, and it is
 * service-authenticated, not public.
 */

const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Customer = require('../models/Customer');

// ─── helpers ──────────────────────────────────────────────────

/** Coerce an unknown value to a trimmed string, or '' — never an object. */
function asString(v) {
  return typeof v === 'string' ? v.trim() : '';
}

/** A stable accent colour derived from the item code (frontend cosmetic). */
function accentFor(seed) {
  const palette = ['#3d8ee0', '#1f9d6b', '#b42318', '#8a63e6', '#b5791f', '#0e7490'];
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

/** Map a Product doc to the frontend Product shape — WITHOUT any price. */
function toPublicProduct(p) {
  const inv = p.inventory || {};
  const specs = Array.isArray(p.specifications)
    ? p.specifications.map((s) => ({
        label: asString(s.name),
        value: asString(s.value) + (s.unit ? ` ${asString(s.unit)}` : ''),
      }))
    : [];
  const categoryPath = p.categoryId && p.categoryId.level1MainCategory
    ? [p.categoryId.level1MainCategory, p.categoryId.level2SubCategory, p.categoryId.level3ProductType]
        .filter(Boolean)
        .join(' > ')
    : '';

  // Pick the primary image URL, or the first image if none is marked primary.
  let imageUrl = null;
  if (Array.isArray(p.images) && p.images.length > 0) {
    const primary = p.images.find((img) => img.isPrimary);
    const chosen = primary || p.images[0];
    if (chosen && chosen.url) {
      imageUrl = asString(chosen.url);
    }
  }

  return {
    itemCode: asString(p.sku),
    name: asString(p.name),
    brand: asString(p.brand),
    category: categoryPath,
    shortDescription: asString(p.shortDescription) || asString(p.description).slice(0, 200),
    uom: asString(inv.unit) || 'piece',
    moq: Number(inv.minOrderQty) || 1,
    step: Number(inv.packSize) || 1,
    leadTimeDays: 3,
    stock: asString(inv.stockStatus) || 'in_stock',
    specs,
    accent: accentFor(asString(p.sku) || asString(p.name)),
    imageUrl,
  };
}

// ─── GET /products — anonymous, price-less catalogue ──────────

exports.getPublicProducts = async (req, res, next) => {
  try {
    const products = await Product.find({ isActive: true })
      .populate('categoryId')
      .lean({ virtuals: false })
      .limit(1000);
    // Re-hydrate populated category fields for the mapper (lean drops virtuals).
    const shaped = products.map(toPublicProduct);
    return res.json(shaped);
  } catch (err) {
    return next(err);
  }
};

// ─── GET /categories ──────────────────────────────────────────

exports.getPublicCategories = async (req, res, next) => {
  try {
    const cats = await Category.find({ isActive: true })
      .select('level1MainCategory')
      .lean();
    // De-duplicate top-level category names for the frontend filter list.
    const names = [...new Set(cats.map((c) => asString(c.level1MainCategory)).filter(Boolean))];
    return res.json(names.sort());
  } catch (err) {
    return next(err);
  }
};

// ─── POST /pricing/calculate — bulk pricing for an RFQ ────────
//
// Body: { customerId, lines: [{ itemCode, qty }], deliveryPincode }
// customerId is currently used only to look the customer up for future
// rate-card logic; the base computation reads Product.pricing. Prices are
// returned here (service-authenticated) and later frozen onto the quote.

exports.calculatePricing = async (req, res, next) => {
  try {
    const body = req.body || {};
    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    if (rawLines.length === 0) {
      return res.status(400).json({ error: 'lines is required' });
    }

    // customerId is optional context. If provided it MUST be a valid ObjectId
    // — never interpolate a client-supplied value into a query unchecked
    // (NoSQL-injection hardening). A bad id is ignored rather than 500'd.
    const customerId = asString(body.customerId);
    if (customerId && mongoose.isValidObjectId(customerId)) {
      // Reserved for rate-card / contract pricing once wired. Looked up
      // safely; not required for the base calculation.
      await Customer.findById(customerId).lean().catch(() => null);
    }

    // Sanitise line inputs: itemCode is a plain string used only for an exact
    // (non-regex) $in match; qty is a positive integer.
    const wanted = new Map();
    for (const l of rawLines) {
      const itemCode = asString(l && l.itemCode).toUpperCase();
      const qty = Math.floor(Number(l && l.qty));
      if (!itemCode || !Number.isFinite(qty) || qty <= 0) continue;
      wanted.set(itemCode, (wanted.get(itemCode) || 0) + qty);
    }
    if (wanted.size === 0) {
      return res.status(400).json({ error: 'no valid lines' });
    }

    // Exact-match lookup by SKU. $in with plain strings — no $regex, so a
    // crafted itemCode cannot become an operator.
    const products = await Product.find({
      sku: { $in: [...wanted.keys()] },
      isActive: true,
    })
      .populate('categoryId')
      .lean();

    const byCode = new Map(products.map((p) => [String(p.sku).toUpperCase(), p]));

    const lines = [];
    for (const [itemCode, qty] of wanted.entries()) {
      const p = byCode.get(itemCode);
      if (!p) continue; // unknown SKU: skip rather than invent a price
      const pricing = p.pricing || {};
      const unitPrice = Number(pricing.basePrice) || 0;
      const gstRate = (Number(pricing.gstRate) || 0) / 100; // model stores percent
      const inv = p.inventory || {};
      const cat = p.categoryId || {};

      const lineSubtotal = Math.round(unitPrice * qty * 100) / 100;
      const gstAmount = Math.round(lineSubtotal * gstRate * 100) / 100;
      const lineTotal = Math.round((lineSubtotal + gstAmount) * 100) / 100;

      lines.push({
        itemCode,
        name: asString(p.name),
        qty,
        uom: asString(inv.unit) || 'piece',
        unitPrice,
        lineSubtotal,
        gstRate,
        gstAmount,
        lineTotal,
        pricingRuleVersion: 'catalogue-base-v1',
        // Optional catalogue detail the PDF tax-invoice layout renders.
        brand: asString(p.brand),
        category: cat.level1MainCategory
          ? [cat.level1MainCategory, cat.level2SubCategory, cat.level3ProductType].filter(Boolean).join(' > ')
          : undefined,
        categoryId: asString(cat.categoryId) || undefined,
        unit: asString(inv.unit) || undefined,
        packSize: Number(inv.packSize) || undefined,
        packLabel: asString(inv.packLabel) || undefined,
        packUom: asString(inv.packUom) || undefined,
        hsnCode: asString(pricing.hsnCode) || asString(cat.hsnCode) || undefined,
        description: asString(p.shortDescription) || asString(p.description) || undefined,
        mrp: Number(pricing.mrp) || undefined,
      });
    }

    if (lines.length === 0) {
      return res.status(422).json({ error: 'none of the requested items are available' });
    }

    const subtotal = Math.round(lines.reduce((s, l) => s + l.lineSubtotal, 0) * 100) / 100;
    const totalGst = Math.round(lines.reduce((s, l) => s + l.gstAmount, 0) * 100) / 100;
    const grandTotal = Math.round((subtotal + totalGst) * 100) / 100;

    return res.json({ lines, subtotal, totalGst, grandTotal, currency: 'INR' });
  } catch (err) {
    return next(err);
  }
};

// ─── POST /customers/ensure-lead — idempotent by email ───────
//
// Body: { companyName, email, mobile, industry }
// Returns { id, email }. Idempotent: the same email always resolves to the
// same Customer. Race-safe: an atomic upsert lets the unique email index
// arbitrate concurrent first-time submissions instead of two find-then-create
// callers both inserting.

exports.ensureLead = async (req, res, next) => {
  try {
    const body = req.body || {};
    const email = asString(body.email).toLowerCase();
    const companyName = asString(body.companyName);
    const mobile = asString(body.mobile);

    // Basic shape check — a plain string email, never an object/operator.
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'valid email is required' });
    }

    // Atomic upsert keyed on the (unique, sparse) contact email. $setOnInsert
    // fills identity only on first creation; a returning lead is left as-is.
    // findOneAndUpdate + upsert is a single op, so concurrent first submits
    // don't both try to insert — the unique index arbitrates and both callers
    // converge on the same document.
    const now = new Date();
    const customer = await Customer.findOneAndUpdate(
      { 'contactDetails.email': email },
      {
        $setOnInsert: {
          companyName: companyName || 'Price Discovery Lead',
          customerType: 'main_admin',
          customerCode: `PDL-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
          'contactDetails.primaryContact': mobile || 'n/a',
          'contactDetails.email': email,
          createdAt: now,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    return res.json({ id: String(customer._id), email });
  } catch (err) {
    // A duplicate-key race (two concurrent inserts) means the other caller
    // won — re-read and return that record rather than 500.
    if (err && err.code === 11000) {
      try {
        const email = asString((req.body || {}).email).toLowerCase();
        const existing = await Customer.findOne({ 'contactDetails.email': email }).lean();
        if (existing) return res.json({ id: String(existing._id), email });
      } catch (_) {
        /* fall through */
      }
    }
    return next(err);
  }
};
