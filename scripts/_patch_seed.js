/**
 * Run: node scripts/_patch_seed.js
 * Writes patched output to scripts/seedDemoReadyData_patched.js
 * Then manually replace seedDemoReadyData.js with the patched file.
 */
const fs   = require('fs');
const path = require('path');

const inFile  = path.join(__dirname, 'seedDemoReadyData.js');
const outFile = path.join(__dirname, 'seedDemoReadyData_patched.js');

let src = fs.readFileSync(inFile, 'utf8');
let changes = 0;

// ── 1. Add generateInvoiceForOrder require ──────────────────────────────────
const reqMarker = "  const Order = require('../src/models/Order');";
const reqInsert = "  const { generateInvoiceForOrder } = require('../src/services/autoInvoiceService');\n";
if (!src.includes(reqInsert)) {
  src = src.replace(reqMarker, reqInsert + reqMarker);
  changes++;
  console.log('1. Added generateInvoiceForOrder require');
}

// ── 2. Remove consolidatedMap + upsertConsolidated helper ──────────────────
const helperStart = '  // Consolidated invoice upsert (mirrors autoInvoiceService logic)';
const helperEnd   = '  // Full order creation helper';
const hs = src.indexOf(helperStart);
const he = src.indexOf(helperEnd);
if (hs !== -1 && he !== -1) {
  src = src.slice(0, hs) + src.slice(he);
  changes++;
  console.log('2. Removed consolidatedMap + upsertConsolidated helper');
} else {
  console.warn('2. WARN: could not find consolidatedMap helper block');
}

// ── 3. Replace steps 3-5 with generateInvoiceForOrder call ─────────────────
// Use line-number based replacement: find line 1897 marker and the step-6 marker
const step3Marker = '    // 3. Single Invoice (client-facing)';
const step6Marker = '    // 6. ClientPayment';
const s3 = src.indexOf(step3Marker);
const s6 = src.indexOf(step6Marker);
if (s3 !== -1 && s6 !== -1) {
  const replacement =
    '    // 3+4+5. Delegate to service — single invoice, consolidated invoice, and payment\n' +
    '    // This ensures dueDate, status, and payment are always consistent with live logic.\n' +
    '    await generateInvoiceForOrder(order, adminId);\n\n' +
    '    // 6. ClientPayment';
  src = src.slice(0, s3) + replacement + src.slice(s6 + '    // 6. ClientPayment'.length);
  changes++;
  console.log('3. Replaced steps 3-5 with generateInvoiceForOrder');
} else {
  console.warn('3. WARN: could not find step 3 or step 6 marker');
}

// ── 4. Remove post-seed ClientPayment loop ─────────────────────────────────
const psStart = '  // POST-SEED: Create one ClientPayment per consolidated invoice';
const psEnd   = "  console.log(`  Budgets: ${await Budget.countDocuments()}`);";
const ps = src.indexOf(psStart);
const pe = src.indexOf(psEnd);
if (ps !== -1 && pe !== -1) {
  src = src.slice(0, ps) + src.slice(pe);
  changes++;
  console.log('4. Removed post-seed ClientPayment loop');
} else {
  console.warn('4. WARN: could not find post-seed ClientPayment block');
}

fs.writeFileSync(outFile, src, 'utf8');
console.log(`\nDone — ${changes}/4 changes applied.`);
console.log(`Output: ${outFile}`);
console.log('Now rename seedDemoReadyData_patched.js -> seedDemoReadyData.js');
