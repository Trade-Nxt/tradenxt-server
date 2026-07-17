/**
 * Scale-test generator for bulk image upload.
 * Self-queries real SKUs from the DB via the products API, generates a synthetic
 * 150-row CSV + matching ZIP of placeholder images, executes /bulk-upload/execute,
 * polls for completion, and reports wall-clock time + any unexpected failures.
 *
 * Usage:
 *   node scripts/generateAndRunScaleTest.js
 *
 * Prerequisites:
 *   - Server running on http://localhost:5000
 *   - SUPER_ADMIN credentials valid
 *   - At least 150 products with valid XX-XXXX category codes in the DB
 *     (script will use however many are available, up to 150)
 */

const axios = require('axios');
const AdmZip = require('adm-zip');
const FormData = require('form-data');
const os = require('os');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'http://localhost:5000/api/v1';
const SUPER_ADMIN = { email: 'admin@tradenxt.com', password: 'Admin@123' };
const TARGET_ROWS = 150;
const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes max

const C = {
  reset:  '\x1b[0m',
  green:  '\x1b[32m',
  red:    '\x1b[31m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
};

const log = (msg, type = 'info') => {
  const color = { info: C.cyan, success: C.green, error: C.red, warning: C.yellow }[type] || C.cyan;
  console.log(`${color}${msg}${C.reset}`);
};

// Generate a minimal valid 1x1 PNG buffer (67 bytes)
function makePlaceholderPng() {
  return Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108020000009001' +
    '2e00000000c4944415478016360f8cfc00000000200016e21bc330000000049454e44ae426082',
    'hex'
  );
}

async function run() {
  log('\n══════════════════════════════════════════════════');
  log('  Bulk Upload Scale-Test Generator');
  log('══════════════════════════════════════════════════\n');

  // ── Step 1: Authenticate ────────────────────────────────────────────────────
  let token;
  try {
    const res = await axios.post(`${BASE_URL}/auth/login`, SUPER_ADMIN);
    token = res.data.accessToken || res.data.token;
    log('Authenticated as super_admin', 'success');
  } catch (err) {
    log(`FATAL: Login failed — ${err.response?.data?.error || err.message}`, 'error');
    process.exit(1);
  }

  const api = axios.create({
    baseURL: BASE_URL,
    headers: { Authorization: `Bearer ${token}` },
  });

  // ── Step 2: Self-query real SKUs with valid category codes ──────────────────
  log('\nQuerying products for valid SKUs...');
  let skus = [];
  let page = 1;
  const pageSize = 100;

  while (skus.length < TARGET_ROWS) {
    let res;
    try {
      res = await api.get('/products', { params: { page, limit: pageSize } });
    } catch (err) {
      log(`FATAL: Product query failed — ${err.response?.data?.error || err.message}`, 'error');
      process.exit(1);
    }

    const products = res.data.products || res.data.data?.products || [];
    if (products.length === 0) break;

    for (const p of products) {
      // Only include products whose category has a valid XX-XXXX code
      const catCode = p.categoryId?.categoryId || p.category?.categoryId;
      if (catCode && /^[A-Z]{2}-\d{4}$/.test(catCode) && p.sku) {
        skus.push({ sku: p.sku, categoryId: catCode, imageCount: p.images?.length || 0 });
      }
      if (skus.length >= TARGET_ROWS) break;
    }

    const total = res.data.total || res.data.data?.total || 0;
    if (page * pageSize >= total) break;
    page++;
  }

  // Filter out products already at the 5-image cap
  skus = skus.filter(s => s.imageCount < 5);

  if (skus.length === 0) {
    log('FATAL: No products with valid category codes and available image slots found.', 'error');
    process.exit(1);
  }

  if (skus.length < TARGET_ROWS) {
    log(`Warning: Only ${skus.length} eligible SKUs found (target was ${TARGET_ROWS}). Proceeding with ${skus.length} rows.`, 'warning');
  } else {
    skus = skus.slice(0, TARGET_ROWS);
  }

  log(`Using ${skus.length} SKUs for scale test.`, 'success');

  // ── Step 3: Generate CSV + ZIP ──────────────────────────────────────────────
  log('\nGenerating synthetic CSV and ZIP...');

  const pngBuffer = makePlaceholderPng();
  const zip = new AdmZip();
  const csvRows = ['sku,filename,isprimary'];

  skus.forEach(({ sku }, i) => {
    const filename = `scale_test_${i + 1}.png`;
    zip.addFile(filename, pngBuffer);
    // First row per SKU gets isPrimary=true; since each SKU appears once, no conflicts
    csvRows.push(`${sku},${filename},true`);
  });

  const tmpDir = os.tmpdir();
  const csvPath = path.join(tmpDir, `scale_test_${Date.now()}.csv`);
  const zipPath = path.join(tmpDir, `scale_test_${Date.now()}.zip`);

  fs.writeFileSync(csvPath, csvRows.join('\n'));
  zip.writeZip(zipPath);
  log(`CSV: ${csvPath}`, 'info');
  log(`ZIP: ${zipPath}`, 'info');

  // ── Step 4: Validate ────────────────────────────────────────────────────────
  log('\nCalling /bulk-upload/validate...');
  let validationId;
  try {
    const form = new FormData();
    form.append('csv', fs.createReadStream(csvPath));
    form.append('zip', fs.createReadStream(zipPath));

    const res = await api.post('/images/bulk-upload/validate', form, {
      headers: form.getHeaders(),
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });

    validationId = res.data.validationId;
    const s = res.data.summary;
    log(`Validate summary: valid=${s.valid} errors=${s.skuNotFound + s.fileMissingInZip + s.invalidCategory + s.imageLimitExceeded} warnings=${s.duplicateRows + s.primaryConflicts + s.orphanedFiles}`, 'info');

    if (res.data.errors?.length > 0) {
      log(`\nValidation errors (unexpected — all rows should be valid):`, 'warning');
      res.data.errors.forEach(e => log(`  Row ${e.row} [${e.sku}] ${e.filename}: ${e.error}`, 'warning'));
    }
  } catch (err) {
    log(`FATAL: Validate failed — ${err.response?.data?.error || err.message}`, 'error');
    process.exit(1);
  }

  // ── Step 5: Execute + poll ──────────────────────────────────────────────────
  log('\nCalling /bulk-upload/execute...');
  const wallStart = Date.now();
  let jobId;

  try {
    const res = await api.post('/images/bulk-upload/execute', { validationId });
    jobId = res.data.jobId;
    log(`Job started: ${jobId} (total=${res.data.total})`, 'success');
  } catch (err) {
    log(`FATAL: Execute failed — ${err.response?.data?.error || err.message}`, 'error');
    process.exit(1);
  }

  // Poll until completed or timeout
  log('\nPolling for job completion...');
  let job;
  const pollDeadline = Date.now() + POLL_TIMEOUT_MS;

  while (Date.now() < pollDeadline) {
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
    try {
      const res = await api.get(`/images/bulk-upload/${jobId}/status`);
      job = res.data;
      process.stdout.write(`\r  processed=${job.processed}/${job.total} succeeded=${job.succeeded} failed=${job.failed}   `);
      if (job.status === 'completed' || job.status === 'failed') break;
    } catch (err) {
      log(`\nWarning: Status poll error — ${err.message}`, 'warning');
    }
  }

  const wallMs = Date.now() - wallStart;
  const wallSec = (wallMs / 1000).toFixed(1);
  console.log(''); // newline after progress line

  // ── Step 6: Report ──────────────────────────────────────────────────────────
  log('\n══════════════════════════════════════════════════');
  log('  Scale-Test Results');
  log('══════════════════════════════════════════════════');
  log(`  Job status:    ${job?.status}`, job?.status === 'completed' ? 'success' : 'error');
  log(`  Total rows:    ${job?.total}`);
  log(`  Succeeded:     ${job?.succeeded}`, 'success');
  log(`  Failed:        ${job?.failed}`, job?.failed > 0 ? 'error' : 'success');
  log(`  Wall-clock:    ${wallSec}s`);

  if (job?.failed > 0) {
    log('\n  Unexpected failures (all rows were valid — investigate these):', 'error');
    (job.failures || []).forEach(f => {
      log(`    SKU=${f.sku} file=${f.filename}: ${f.error}`, 'error');
      if (f.detail && typeof f.detail === 'object') {
        log(`    detail: ${JSON.stringify(f.detail)}`, 'error');
      }
    });
    process.exit(1);
  }

  if (job?.status !== 'completed') {
    log('\nJob did not reach completed status within timeout.', 'error');
    process.exit(1);
  }

  log('\nScale test completed with no unexpected failures.', 'success');

  // Cleanup temp files
  try { fs.unlinkSync(csvPath); fs.unlinkSync(zipPath); } catch {}

  process.exit(0);
}

run();
