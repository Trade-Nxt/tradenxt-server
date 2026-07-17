/**
 * Verification script for bulk image upload validation logic.
 * Calls POST /api/v1/images/bulk-upload/validate with the test fixtures and
 * asserts every named field in the summary object.
 *
 * Usage:
 *   node scripts/verifyBulkUploadValidation.js
 *
 * Prerequisites:
 *   - Server running on http://localhost:5000
 *   - Test fixtures present at the paths below
 *   - SUPER_ADMIN credentials valid
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const FormData = require('form-data');

const BASE_URL = 'http://localhost:5000/api/v1';
const SUPER_ADMIN = { email: 'admin@tradenxt.com', password: 'Admin@123' };

// ── Update these paths to point at your local test fixtures ──────────────────
const CSV_PATH = path.resolve(__dirname, '../test-fixtures/bulk_upload_test.csv');
const ZIP_PATH = path.resolve(__dirname, '../test-fixtures/bulk_upload_test_images.zip');
// ─────────────────────────────────────────────────────────────────────────────

// Expected summary values — update these to match your test fixture design
const EXPECTED = {
  skuNotFound:        1,
  fileMissingInZip:   1,
  duplicateRows:      2,
  imageLimitExceeded: 1,
  orphanedFiles:      1,
  primaryConflicts:   1,
  invalidCategory:    0,
};

const C = {
  reset:   '\x1b[0m',
  green:   '\x1b[32m',
  red:     '\x1b[31m',
  yellow:  '\x1b[33m',
  cyan:    '\x1b[36m',
};

let passed = 0;
let failed = 0;

function assert(label, actual, expected) {
  if (actual === expected) {
    console.log(`${C.green}  ✅ PASS${C.reset}  ${label}: ${actual}`);
    passed++;
  } else {
    console.log(`${C.red}  ❌ FAIL${C.reset}  ${label}: expected ${expected}, got ${actual}`);
    failed++;
  }
}

async function run() {
  console.log(`\n${C.cyan}══════════════════════════════════════════════════${C.reset}`);
  console.log(`${C.cyan}  Bulk Upload Validation — Verification Script${C.reset}`);
  console.log(`${C.cyan}══════════════════════════════════════════════════${C.reset}\n`);

  // Check fixtures exist
  for (const [label, p] of [['CSV', CSV_PATH], ['ZIP', ZIP_PATH]]) {
    if (!fs.existsSync(p)) {
      console.error(`${C.red}FATAL: ${label} fixture not found at ${p}${C.reset}`);
      process.exit(1);
    }
  }

  // Authenticate
  let token;
  try {
    const loginRes = await axios.post(`${BASE_URL}/auth/login`, SUPER_ADMIN);
    token = loginRes.data.accessToken || loginRes.data.token;
    console.log(`${C.cyan}Authenticated as super_admin${C.reset}\n`);
  } catch (err) {
    console.error(`${C.red}FATAL: Login failed — ${err.response?.data?.error || err.message}${C.reset}`);
    process.exit(1);
  }

  // Call /bulk-upload/validate
  let summary, errors, warnings;
  try {
    const form = new FormData();
    form.append('csv', fs.createReadStream(CSV_PATH));
    form.append('zip', fs.createReadStream(ZIP_PATH));

    const res = await axios.post(`${BASE_URL}/images/bulk-upload/validate`, form, {
      headers: { ...form.getHeaders(), Authorization: `Bearer ${token}` },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });

    ({ summary, errors, warnings } = res.data);
    console.log(`${C.cyan}Validate response summary:${C.reset}`, JSON.stringify(summary, null, 2), '\n');
  } catch (err) {
    console.error(`${C.red}FATAL: /bulk-upload/validate call failed — ${err.response?.data?.error || err.message}${C.reset}`);
    process.exit(1);
  }

  // Assert all named summary fields
  console.log(`${C.cyan}── Summary field assertions ─────────────────────${C.reset}`);
  for (const [key, expected] of Object.entries(EXPECTED)) {
    assert(key, summary[key], expected);
  }

  // Primary-conflict note: validate surfaces primaryConflicts in warnings[].
  // The first isPrimary=true row per SKU is kept as primary in valid[]; subsequent
  // ones are downgraded and appear in warnings with category='primaryConflicts'.
  // The actual "only one primary per product" guarantee at execute time is enforced
  // by the defense-in-depth check in confirmProductImage (DB read before $push).
  // To verify post-execute behavior, run the scale-test script and inspect
  // Product.images for any product with more than one isPrimary=true entry.
  console.log(`\n${C.yellow}  ℹ  Primary-conflict post-execute check: run verifyScaleTest.js after execute${C.reset}`);
  console.log(`${C.yellow}     and assert no product has more than one isPrimary=true image.${C.reset}`);

  // Final result
  console.log(`\n${C.cyan}── Result ───────────────────────────────────────${C.reset}`);
  console.log(`  Passed: ${C.green}${passed}${C.reset}  Failed: ${failed > 0 ? C.red : C.green}${failed}${C.reset}\n`);

  if (failed > 0) {
    console.error(`${C.red}Verification FAILED — ${failed} assertion(s) did not match.${C.reset}\n`);
    process.exit(1);
  } else {
    console.log(`${C.green}All assertions passed.${C.reset}\n`);
    process.exit(0);
  }
}

run();
