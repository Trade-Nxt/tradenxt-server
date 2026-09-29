const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const DeliveryChallan = require('../models/DeliveryChallan');
const VendorOrder = require('../models/VendorOrder');
const MatchConfig = require('../models/MatchConfig');
const Vendor = require('../models/Vendor');

// ─── Default tolerances (used when no MatchConfig exists for the tenant) ──────
const DEFAULT_TOLERANCES = {
  pricePct:   0.02,
  priceAbs:   250,
  qtyPct:     0.05,
  valueAbs:   500,
  chargePct:  0.10
};
const DEFAULT_OCR_THRESHOLD    = 0.85;
const DEFAULT_AUTO_PASS_BELOW  = 500;

// ─── Stage 0: Load all documents and resolve tenant config ────────────────────
async function loadContext(invoiceId) {
  if (!invoiceId || !invoiceId.toString().match(/^[a-f\d]{24}$/i)) {
    throw Object.assign(new Error('Invalid invoice ID'), { status: 400 });
  }
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) throw Object.assign(new Error('Invoice not found'), { status: 404 });

  const orderId = invoice.orderId || invoice.challans?.[0]?.orderId;
  const order   = orderId ? await Order.findById(orderId) : null;

  // Collect challan(s)
  let challans = [];
  if (invoice.challans?.length > 0) {
    const ids = invoice.challans.map(c => c.challanId);
    challans = await DeliveryChallan.find({ _id: { $in: ids } });
  } else if (orderId) {
    const dc = await DeliveryChallan.findOne({ orderId });
    if (dc) challans = [dc];
  }

  // VendorOrder for GRN timestamp
  const vendorOrder = orderId
    ? await VendorOrder.findOne({ orderId }).select('grnConfirmedAt grnConfirmedBy vendorId')
    : null;

  // Vendor record for authoritative GSTIN
  const vendor = invoice.vendorId
    ? await Vendor.findById(invoice.vendorId).select('gstin companyName')
    : null;

  // Tenant config — fall back to defaults if not configured
  const customerId = invoice.customerId || order?.customerId;
  const config = customerId
    ? await MatchConfig.findOne({ customerId })
    : null;

  const tolerances       = config?.tolerances       || DEFAULT_TOLERANCES;
  const ocrThreshold     = config?.ocrConfidenceThreshold ?? DEFAULT_OCR_THRESHOLD;
  const autoPassBelow    = config?.autoPassBelowValue     ?? DEFAULT_AUTO_PASS_BELOW;
  const doaThresholds    = config?.doaThresholds          || [];

  return { invoice, order, challans, vendorOrder, vendor, tolerances, ocrThreshold, autoPassBelow, doaThresholds };
}

// ─── Stage 1: Pre-checks — header-level and fraud flags ──────────────────────
function runPreChecks(ctx) {
  const { invoice, order, challans, vendorOrder, vendor, ocrThreshold } = ctx;
  const flags = [];
  const ocr   = invoice.supplierInvoiceRaw;

  // OCR confidence gate — only check if OCR was actually attempted (score > 0)
  const ocrScore = invoice.supplierInvoiceAccuracy?.score;
  if (ocrScore != null && ocrScore > 0 && ocrScore / 100 < ocrThreshold) {
    flags.push({ code: 'LOW_OCR_CONFIDENCE', severity: 'critical',
      message: `OCR confidence ${ocrScore}% is below threshold ${Math.round(ocrThreshold * 100)}%`,
      field: 'supplierInvoiceAccuracy.score',
      invoiceValue: ocrScore });
  }

  // No supplier invoice uploaded yet
  if (!ocr && !invoice.supplierInvoiceFileUrl) {
    flags.push({ code: 'NO_SUPPLIER_INVOICE', severity: 'critical',
      message: 'No supplier invoice uploaded — upload required before matching',
      field: 'supplierInvoiceFileUrl' });
    return flags;
  }

  // File uploaded but OCR unavailable (e.g. no Bedrock credentials) — continue matching on platform data
  if (!ocr) {
    // Still resolve invoice total from platform data so fraud checks and disposition have a baseline
    if (order) {
      ctx._resolvedInvoiceTotal = invoice.totals?.grandTotal || invoice.amount || 0;
    }
    return flags;
  }

  // No linked PO
  if (!order) {
    flags.push({ code: 'NO_VALID_PO', severity: 'critical',
      message: 'No purchase order linked to this invoice' });
  }

  // No GRN / delivery challan
  if (challans.length === 0) {
    flags.push({ code: 'NO_GRN', severity: 'critical',
      message: 'No delivery challan (GRN) found for this order' });
  }

  // Invoice date before GRN confirmation date
  if (vendorOrder?.grnConfirmedAt && ocr.date) {
    const invoiceDate = parseOcrDate(ocr.date);
    if (invoiceDate && invoiceDate < vendorOrder.grnConfirmedAt) {
      flags.push({ code: 'INVOICE_BEFORE_GRN', severity: 'critical',
        message: `Invoice date ${ocr.date} is before GRN confirmation ${vendorOrder.grnConfirmedAt.toISOString().slice(0, 10)}`,
        field: 'date',
        invoiceValue: ocr.date,
        orderValue: vendorOrder.grnConfirmedAt });
    }
  }

  // Supplier GSTIN mismatch — only check for non-vendor invoices
  // For vendor invoices the OCR reads the platform's own GSTIN (seller), not the vendor's
  if (ocr.vendor_gstin && !invoice.isVendorInvoice) {
    const authorativeGstin = vendor?.gstin || challans[0]?.vendorDetails?.gstin;
    if (authorativeGstin && normaliseGstin(ocr.vendor_gstin) !== normaliseGstin(authorativeGstin)) {
      flags.push({ code: 'GSTIN_MISMATCH', severity: 'critical',
        message: `Supplier GSTIN on invoice (${ocr.vendor_gstin}) does not match vendor record (${authorativeGstin})`,
        field: 'vendor_gstin',
        invoiceValue: ocr.vendor_gstin,
        orderValue: authorativeGstin });
    }
  }

  // Duplicate invoice number check
  if (ocr.invoice_number) {
    // Async check is done outside this sync fn — flag is added in runEngine if needed
    ctx._invoiceNumberToCheck = ocr.invoice_number;
  }

  // PO over-billed: invoice total > order grand total (beyond tolerance)
  if (order && (ocr.total_amount != null || invoice.amount)) {
    const orderTotal   = order.totals?.grandTotal || 0;
    // Use OCR total only if it is plausible (within 10x of PO total); otherwise fall back to platform amount
    const ocrTotal     = ocr.total_amount;
    const platformTotal = invoice.totals?.grandTotal || invoice.amount || 0;
    const invoiceTotal = (ocrTotal != null && orderTotal > 0 && ocrTotal <= orderTotal * 10)
      ? ocrTotal
      : platformTotal;
    ctx._resolvedInvoiceTotal = invoiceTotal; // share with fraud checks
    if (orderTotal > 0 && invoiceTotal > orderTotal * 1.02) {
      ctx._poOverBilledFired = true;
      flags.push({ code: 'PO_OVER_BILLED', severity: 'critical',
        message: `Invoice total ₹${invoiceTotal} exceeds PO total ₹${orderTotal}`,
        field: 'total_amount',
        orderValue: orderTotal,
        invoiceValue: invoiceTotal });
    }
  }

  return flags;
}

// ─── Stage 2: Line-level 3-way match ─────────────────────────────────────────
function runLineMatch(ctx) {
  const { invoice, order, challans, tolerances } = ctx;
  const ocr = invoice.supplierInvoiceRaw;

  const orderItems    = buildOrderItemMap(order?.items || []);
  const challanItems  = buildChallanItemMap(challans);
  const ocrItems      = buildOcrItemMap(ocr?.line_items || []);
  const platformItems = buildPlatformItemMap(invoice.items || []);

  // Filter OCR items to only those that actually appear on the PO.
  // This prevents hallucinated / wrong-invoice OCR items from polluting the match.
  const filteredOcrItems = {};
  for (const [name, val] of Object.entries(ocrItems)) {
    if (orderItems[name]) filteredOcrItems[name] = val;
  }

  // If OCR was performed and has line items, but NONE of them match the PO,
  // it means the wrong invoice was uploaded — flag every OCR item as UNORDERED
  const ocrHasItems = Object.keys(ocrItems).length > 0;
  const ocrMatchedAny = Object.keys(filteredOcrItems).length > 0;
  if (ocrHasItems && !ocrMatchedAny) {
    // Wrong invoice uploaded — return all OCR items as UNORDERED_ITEM exceptions
    const wrongInvoiceFlags = Object.keys(ocrItems).map(name => ({
      code: 'UNORDERED_ITEM', severity: 'critical',
      message: `Item "${name}" on uploaded invoice does not belong to this order`,
      itemName: name, invoiceValue: ocrItems[name].quantity
    }));
    // Also flag all PO items as missing from the uploaded invoice
    const missingFlags = Object.keys(orderItems).map(name => ({
      code: 'UNORDERED_ITEM', severity: 'critical',
      message: `Item "${name}" was ordered but is not present on the uploaded invoice`,
      itemName: name, orderValue: orderItems[name].quantity
    }));
    const wrongInvoiceResults = [
      ...Object.keys(ocrItems).map(name => ({
        itemName: name, hsnCode: null,
        orderQty: null, challanQty: null, invoiceQty: ocrItems[name].quantity,
        orderPrice: null, invoicePrice: ocrItems[name].unit_price,
        priceDelta: null, taxRate: null, expectedTax: null,
        lineStatus: 'EXCEPTION', reasonCode: 'UNORDERED_ITEM'
      })),
      ...Object.keys(orderItems).map(name => ({
        itemName: name, hsnCode: null,
        orderQty: orderItems[name].quantity, challanQty: challanItems[name]?.quantity ?? null, invoiceQty: null,
        orderPrice: platformItems[name]?.unit_price ?? orderItems[name].unitPrice,
        invoicePrice: null, priceDelta: null, taxRate: null, expectedTax: null,
        lineStatus: 'EXCEPTION', reasonCode: 'NO_GRN'
      }))
    ];
    return { lineResults: wrongInvoiceResults, lineFlags: [...wrongInvoiceFlags, ...missingFlags] };
  }

  const lineResults = [];
  const lineFlags   = [];

  // Union of PO + challan items only — OCR items outside the PO are ignored at line level
  // (PO_OVER_BILLED / EXCESS_CHARGES header flags already cover the total discrepancy)
  const allNames = new Set([
    ...Object.keys(orderItems),
    ...Object.keys(challanItems)
  ]);

  for (const name of allNames) {
    const oi = orderItems[name];
    const ci = challanItems[name];
    // Prefer filtered OCR item, fall back to platform invoice item
    const ocrItem      = filteredOcrItems[name];
    const platformItem = platformItems[name];

    // If OCR price is within 2% of platform price, trust platform price (OCR misread guard)
    // Also recompute ocr_line_amount using corrected price so tax back-calculation stays consistent
    let ii = ocrItem || platformItem;
    if (ocrItem && platformItem?.unit_price != null && ocrItem.unit_price != null) {
      const diff = Math.abs(ocrItem.unit_price - platformItem.unit_price) / (platformItem.unit_price || 1);
      if (diff <= 0.02) {
        const correctedPrice = platformItem.unit_price;
        const correctedLineAmount = ocrItem.ocr_line_amount != null && ocrItem.quantity != null
          ? Math.round((correctedPrice * ocrItem.quantity + (ocrItem.ocr_line_amount - ocrItem.unit_price * ocrItem.quantity)) * 100) / 100
          : ocrItem.ocr_line_amount;
        ii = { ...ocrItem, unit_price: correctedPrice, ocr_line_amount: correctedLineAmount };
      }
    }

    const result = {
      itemName:     name,
      hsnCode:      oi?.hsnCode || ci?.hsnCode || ii?.hsn_code || null,
      orderQty:     oi?.quantity   ?? null,
      challanQty:   ci?.quantity   ?? null,
      invoiceQty:   ii?.quantity   ?? null,
      orderPrice:   platformItem?.unit_price ?? oi?.unitPrice ?? null,
      invoicePrice: ii?.unit_price ?? null,
      priceDelta:   null,
      taxRate:      ii?.tax_rate   ?? oi?.gstRate ?? null,
      expectedTax:  null,
      lineStatus:   'AUTO_MATCHED',
      reasonCode:   null
    };

    // Item not on PO
    if (!oi) {
      result.lineStatus = 'EXCEPTION';
      result.reasonCode = 'UNORDERED_ITEM';
      lineFlags.push({ code: 'UNORDERED_ITEM', severity: 'critical',
        message: `Item "${name}" on invoice was not ordered`,
        itemName: name, invoiceValue: ii?.quantity });
      lineResults.push(result);
      continue;
    }

    // Item not on challan
    if (!ci) {
      result.lineStatus = 'EXCEPTION';
      result.reasonCode = 'NO_GRN';
      lineFlags.push({ code: 'NO_GRN', severity: 'critical',
        message: `Item "${name}" has no delivery challan entry`,
        itemName: name, orderValue: oi.quantity });
      lineResults.push(result);
      continue;
    }

    let hasVariance = false;

    // Quantity check: invoice qty vs challan qty (what was actually delivered)
    // Also check invoice qty vs order qty as a secondary signal
    const qtyTol = Math.max(oi.quantity * tolerances.qtyPct, 0.01);
    if (ii) {
      const invoiceQty = ii.quantity || 0;
      if (Math.abs(invoiceQty - ci.quantity) > qtyTol) {
        hasVariance = true;
        lineFlags.push({ code: 'QTY_VARIANCE', severity: 'warning',
          message: `Qty variance for "${name}": delivered ${ci.quantity}, invoiced ${invoiceQty}`,
          itemName: name,
          orderValue: oi.quantity, challanValue: ci.quantity, invoiceValue: invoiceQty });
      } else if (Math.abs(invoiceQty - oi.quantity) > qtyTol) {
        // Invoice matches delivery but delivery differs from order — flag as informational
        hasVariance = true;
        lineFlags.push({ code: 'QTY_VARIANCE', severity: 'warning',
          message: `Qty variance for "${name}": ordered ${oi.quantity}, invoiced ${invoiceQty}`,
          itemName: name,
          orderValue: oi.quantity, challanValue: ci.quantity, invoiceValue: invoiceQty });
      }
    }

    // Price check: platform invoice price vs OCR price (agreed price vs what vendor submitted)
    // PO price is used only as a secondary check for significant over-billing
    if (ii?.unit_price != null) {
      const agreedPrice = platformItem?.unit_price ?? oi.unitPrice;
      const delta    = ii.unit_price - agreedPrice;
      const absDelta = Math.abs(delta);
      const pctDelta = agreedPrice > 0 ? absDelta / agreedPrice : 0;
      result.priceDelta = Math.round(delta * 100) / 100;

      const pctTolAmt    = agreedPrice * tolerances.pricePct;
      const effectiveTol = Math.min(pctTolAmt, tolerances.priceAbs);

      if (absDelta > effectiveTol) {
        hasVariance = true;
        lineFlags.push({ code: 'PRICE_VARIANCE',
          severity: pctDelta > 0.10 ? 'critical' : 'warning',
          message: `Price variance for "${name}": agreed ₹${agreedPrice}, invoice ₹${ii.unit_price} (${(pctDelta * 100).toFixed(1)}%)`,
          itemName: name,
          orderValue: agreedPrice, invoiceValue: ii.unit_price });
      }
    }

    // Tax / math check — compute actual tax from corrected price, not raw OCR amount
    if (ii?.unit_price != null && ii?.quantity != null && ii?.tax_rate != null) {
      const expectedTax = Math.round(ii.unit_price * ii.quantity * (ii.tax_rate / 100) * 100) / 100;
      result.expectedTax = expectedTax;
      // Back-compute actual tax from OCR line total using the corrected unit price
      const ocrLineAmount = ii.ocr_line_amount ?? null;
      const actualTax = ocrLineAmount != null
        ? Math.round((ocrLineAmount - ii.unit_price * ii.quantity) * 100) / 100
        : null;
      if (actualTax != null && Math.abs(actualTax - expectedTax) > 1) {
        hasVariance = true;
        lineFlags.push({ code: 'TAX_ERROR', severity: 'warning',
          message: `Tax error for "${name}": expected ₹${expectedTax}, found ₹${actualTax}`,
          itemName: name, orderValue: expectedTax, invoiceValue: actualTax });
      }
    }

    if (hasVariance) result.lineStatus = 'MATCHED_WITH_VARIANCE';
    lineResults.push(result);
  }

  return { lineResults, lineFlags };
}

// ─── Stage 3: Fraud / compliance checks ──────────────────────────────────────
async function runFraudChecks(ctx, invoiceId) {
  const { invoice, order, tolerances } = ctx;
  const ocr   = invoice.supplierInvoiceRaw;
  const flags = [];

  if (!ocr) return flags;

  // Duplicate invoice number
  if (ctx._invoiceNumberToCheck) {
    const dup = await Invoice.findOne({
      _id: { $ne: invoiceId },
      vendorId: invoice.vendorId,
      'supplierInvoiceRaw.invoice_number': ctx._invoiceNumberToCheck
    }).select('_id invoiceNumber');
    if (dup) {
      flags.push({ code: 'DUPLICATE_INVOICE', severity: 'critical',
        message: `Invoice number "${ctx._invoiceNumberToCheck}" already exists on invoice ${dup.invoiceNumber}`,
        field: 'invoice_number', invoiceValue: ctx._invoiceNumberToCheck });
    }
  }

  // Split invoicing: same vendor, same order, multiple invoices close in value
  if (invoice.vendorId && order) {
    const siblings = await Invoice.countDocuments({
      _id: { $ne: invoiceId },
      vendorId: invoice.vendorId,
      orderId: order._id
    });
    if (siblings > 0) {
      flags.push({ code: 'SPLIT_INVOICING', severity: 'warning',
        message: `${siblings} other invoice(s) already exist for this vendor+order combination`,
        field: 'orderId', invoiceValue: siblings + 1 });
    }
  }

  // Excess charges: invoice total vs order total
  // Skip if PO_OVER_BILLED already fired (same root cause, avoid duplicate flags)
  if (order && !ctx._poOverBilledFired) {
    const orderTotal   = order.totals?.grandTotal || 0;
    const invoiceTotal = ctx._resolvedInvoiceTotal
      ?? ocr.total_amount
      ?? invoice.totals?.grandTotal
      ?? invoice.amount
      ?? 0;
    const chargeDiff   = invoiceTotal - orderTotal;
    if (orderTotal > 0 && chargeDiff > 0) {
      const chargePct = chargeDiff / orderTotal;
      if (chargePct > tolerances.chargePct) {
        flags.push({ code: 'EXCESS_CHARGES', severity: 'warning',
          message: `Invoice total ₹${invoiceTotal} exceeds PO total ₹${orderTotal} by ${(chargePct * 100).toFixed(1)}% (threshold ${tolerances.chargePct * 100}%)`,
          field: 'total_amount',
          orderValue: orderTotal, invoiceValue: invoiceTotal });
      }
    }
  }

  return flags;
}

// ─── Stage 4: Disposition — compute final status and match score ──────────────
function computeDisposition(allFlags, lineResults, invoice, autoPassBelow, doaThresholds, resolvedTotal) {
  const hasCritical = allFlags.some(f => f.severity === 'critical');
  const hasWarning  = allFlags.some(f => f.severity === 'warning');
  const invoiceTotal = resolvedTotal ?? invoice.supplierInvoiceRaw?.total_amount ?? invoice.totals?.grandTotal ?? invoice.amount ?? 0;

  let status;
  if (allFlags.length === 0) {
    status = 'matched';
  } else if (hasCritical) {
    status = invoiceTotal <= autoPassBelow ? 'matched' : 'pending_review';
  } else if (hasWarning) {
    status = 'partial';
  } else {
    status = 'matched';
  }

  // Match score: % of line results that are AUTO_MATCHED
  const total   = lineResults.length || 1;
  const passed  = lineResults.filter(r => r.lineStatus === 'AUTO_MATCHED').length;
  const matchScore = Math.round((passed / total) * 100);

  // DOA: find the right approver tier for this invoice value
  let assignedApproverRole = null;
  if (status === 'pending_review' && doaThresholds.length > 0) {
    const sorted = [...doaThresholds].sort((a, b) => (a.limit ?? Infinity) - (b.limit ?? Infinity));
    const tier   = sorted.find(t => t.limit === null || invoiceTotal <= t.limit);
    assignedApproverRole = tier?.approverRole || null;
  }

  return { status, matchScore, assignedApproverRole };
}

// ─── Main entry point ─────────────────────────────────────────────────────────
async function performThreeWayMatch(invoiceId) {
  const ctx = await loadContext(invoiceId);
  const { invoice, autoPassBelow, doaThresholds } = ctx;

  // Stage 1 — pre-checks
  const headerFlags = runPreChecks(ctx);

  // Stage 2 — line match
  const { lineResults, lineFlags } = runLineMatch(ctx);

  // Stage 3 — fraud checks (async)
  const fraudFlags = await runFraudChecks(ctx, invoiceId);

  // Merge all flags, deduplicate by code+itemName
  const allFlags = deduplicateFlags([...headerFlags, ...lineFlags, ...fraudFlags]);

  // Stage 4 — disposition
  const { status, matchScore, assignedApproverRole } = computeDisposition(
    allFlags, lineResults, invoice, autoPassBelow, doaThresholds, ctx._resolvedInvoiceTotal
  );

  // Build backward-compat discrepancies array
  const discrepancies = allFlags.map(f => ({
    field:        f.code,
    itemName:     f.itemName || null,
    orderValue:   f.orderValue   ?? null,
    challanValue: f.challanValue ?? null,
    invoiceValue: f.invoiceValue ?? null,
    severity:     f.severity === 'critical' ? 'critical' : f.severity === 'warning' ? 'warning' : 'info'
  }));

  // Ensure threeWayMatch subdocument exists (guard for pre-Phase-1 invoices)
  if (!invoice.threeWayMatch) {
    invoice.threeWayMatch = {};
  }
  if (!Array.isArray(invoice.threeWayMatch.auditLog)) {
    invoice.threeWayMatch.auditLog = [];
  }

  // Persist to Invoice
  invoice.threeWayMatch.status      = status;
  invoice.threeWayMatch.matchedAt   = new Date();
  invoice.threeWayMatch.matchScore  = matchScore;
  invoice.threeWayMatch.flags       = allFlags;
  invoice.threeWayMatch.lineResults = lineResults;
  invoice.threeWayMatch.discrepancies = discrepancies; // backward compat

  // If match is approved or auto-matched, mark for Zoho nightly sync as a vendor bill
  if (status === 'approved' || status === 'matched') {
    invoice.zohoSyncStatus = 'pending';
  }

  // Audit log entry
  invoice.threeWayMatch.auditLog.push({
    action:      'match_run',
    performedBy: 'system',
    performedAt: new Date(),
    reason:      `Automated 3-way match. Status: ${status}. Score: ${matchScore}`,
    correctedFields: null
  });

  invoice.markModified('threeWayMatch');
  await invoice.save();

  return {
    invoiceId:            invoice._id,
    invoiceNumber:        invoice.invoiceNumber,
    status,
    matchScore,
    assignedApproverRole: assignedApproverRole || null,
    flags:                allFlags,
    lineResults,
    summary: {
      totalLines:    lineResults.length,
      autoMatched:   lineResults.filter(r => r.lineStatus === 'AUTO_MATCHED').length,
      withVariance:  lineResults.filter(r => r.lineStatus === 'MATCHED_WITH_VARIANCE').length,
      exceptions:    lineResults.filter(r => r.lineStatus === 'EXCEPTION').length,
      critical:      allFlags.filter(f => f.severity === 'critical').length,
      warnings:      allFlags.filter(f => f.severity === 'warning').length
    }
  };
}

// ─── Item map builders ────────────────────────────────────────────────────────
function buildOrderItemMap(items) {
  const map = {};
  for (const item of items) {
    const name = normaliseName(item.name || '');
    if (!name) continue;
    map[name] = {
      quantity:  item.quantity  || 0,
      unitPrice: item.unitPrice || 0,
      gstRate:   item.gstRate   || 0,
      hsnCode:   item.hsnCode   || null
    };
  }
  return map;
}

function buildChallanItemMap(challans) {
  const map = {};
  for (const challan of challans) {
    for (const item of challan.items || []) {
      const name = normaliseName(item.itemName || '');
      if (!name) continue;
      if (map[name]) {
        map[name].quantity += item.quantity || 0;
      } else {
        map[name] = { quantity: item.quantity || 0, hsnCode: item.hsnCode || null };
      }
    }
  }
  return map;
}

function buildOcrItemMap(lineItems) {
  const map = {};
  for (const item of lineItems) {
    const name = normaliseName(item.name || item.description || '');
    if (!name) continue;
    map[name] = {
      quantity:        item.quantity   ?? null,
      unit_price:      item.unit_price ?? null,
      tax_rate:        item.tax_rate   ?? null,
      ocr_line_amount: item.amount     ?? null, // raw OCR line total, used to back-compute tax
      hsn_code:        item.hsn_code   || null
    };
  }
  return map;
}

function buildPlatformItemMap(items) {
  const map = {};
  for (const item of items) {
    const name = normaliseName(item.name || '');
    if (!name) continue;
    map[name] = {
      quantity:   item.quantity   ?? null,
      unit_price: item.unitPrice  ?? null,
      tax_rate:   item.gstRate    ?? null,
      tax_amount: item.gstAmount  ?? null,
      hsn_code:   item.hsnCode    || null
    };
  }
  return map;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function normaliseName(str) {
  return str.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')  // replace punctuation/hyphens with space
    .replace(/\s+/g, ' ')
    .trim();
}

function normaliseGstin(str) {
  return (str || '').toUpperCase().replace(/\s/g, '');
}

function parseOcrDate(dateStr) {
  if (!dateStr) return null;
  // Handles DD/MM/YYYY
  const parts = dateStr.split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    const dt = new Date(`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(dateStr);
  return isNaN(dt.getTime()) ? null : dt;
}

function deduplicateFlags(flags) {
  const seen = new Set();
  return flags.filter(f => {
    const key = `${f.code}|${f.itemName || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = { performThreeWayMatch };
