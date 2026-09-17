const fs = require('fs');
const path = require('path');
const os = require('os');
const { parse } = require('csv-parse/sync');
const AdmZip = require('adm-zip');
const { v4: uuidv4 } = require('uuid');
const _pLimit = require('p-limit');
const pLimit = _pLimit.default || _pLimit;
const Product = require('../models/Product');
const { getPresignedUploadUrl, confirmProductImage } = require('./imageController');
const axios = require('axios');

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
const MAX_FILES = 500;

const validationStore = new Map();
const jobStore = new Map();

// Cleanup old entries after 1 hour
setInterval(() => {
  const cutoff = Date.now() - 3600000;
  for (const [k, v] of validationStore) { if (v.createdAt < cutoff) validationStore.delete(k); }
  for (const [k, v] of jobStore) { if (v.createdAt < cutoff) jobStore.delete(k); }
}, 3600000);

const validateBulkUpload = async (req, res) => {
  try {
    const csvFile = req.files?.csv?.[0];
    const zipFile = req.files?.zip?.[0];

    if (!csvFile || !zipFile) {
      return res.status(400).json({ error: 'Both CSV and ZIP files are required' });
    }

    const csvContent = fs.readFileSync(csvFile.path, 'utf8');
    const rows = parse(csvContent, { columns: true, skip_empty_lines: true, trim: true });

    if (rows.length === 0) return res.status(400).json({ error: 'CSV file is empty' });
    if (rows.length > MAX_FILES) return res.status(400).json({ error: `CSV exceeds ${MAX_FILES} rows` });

    const rawCols = Object.keys(rows[0]);
    const colMap = {};
    for (const c of rawCols) colMap[c.toLowerCase().replace(/[^a-z]/g, '')] = c;

    const skuKey = colMap['sku'];
    const filenameKey = colMap['filename'] || colMap['file'] || colMap['imagefilename'] || colMap['imagename'] || colMap['image'];
    const isPrimaryKey = colMap['isprimary'] || colMap['primary'];

    const missingCols = [];
    if (!skuKey) missingCols.push('sku');
    if (!filenameKey) missingCols.push('filename');
    if (!isPrimaryKey) missingCols.push('isprimary');
    if (missingCols.length) return res.status(400).json({ error: `Missing CSV columns: ${missingCols.join(', ')}. Found: ${rawCols.join(', ')}` });

    const zip = new AdmZip(zipFile.path);
    const zipEntries = new Set(zip.getEntries().map(e => e.entryName.toLowerCase()));

    // Validate SKUs exist in DB
    const skus = [...new Set(rows.map(r => r[skuKey]?.toUpperCase()).filter(Boolean))];
    const products = await Product.find({ sku: { $in: skus } })
      .select('sku _id categoryId images')
      .populate('categoryId', 'categoryId')
      .lean();
    const productMap = new Map(products.map(p => [p.sku, p]));

    // Pre-load existing image counts for all matched SKUs (for 5-image cap check)
    const existingImageCounts = new Map(
      products.map(p => [p.sku, p.images?.length || 0])
    );

    const valid = [], errors = [], warnings = [];

    // Tracking sets for duplicate detection, image cap, and primary conflicts
    const seenSkuFile = new Set();       // for duplicate detection
    const batchImageCount = new Map();   // sku -> count of valid rows added this batch
    const skuHasPrimary = new Set();     // skus that already have a primary assigned this batch

    // Track which ZIP filenames are referenced by any CSV row (for orphan detection)
    const referencedFiles = new Set();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const sku = row[skuKey]?.toUpperCase();
      const filename = row[filenameKey]?.trim();
      const rowNum = i + 2;

      if (!sku) { errors.push({ row: rowNum, sku, filename, category: 'skuNotFound', error: 'Missing SKU' }); continue; }
      if (!filename) { errors.push({ row: rowNum, sku, filename, category: 'fileMissingInZip', error: 'Missing filename' }); continue; }

      const ext = path.extname(filename).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        errors.push({ row: rowNum, sku, filename, category: 'fileMissingInZip', error: `Invalid file type "${ext}". Allowed: jpg, jpeg, png` });
        continue;
      }

      const isPrimaryRaw = row[isPrimaryKey]?.trim().toLowerCase();
      if (!['true', 'false'].includes(isPrimaryRaw)) {
        errors.push({ row: rowNum, sku, filename, category: 'skuNotFound', error: `isprimary must be "true" or "false", got "${row[isPrimaryKey]}"` });
        continue;
      }
      let isPrimary = isPrimaryRaw === 'true';

      if (!productMap.has(sku)) {
        errors.push({ row: rowNum, sku, filename, category: 'skuNotFound', error: `Product with SKU "${sku}" not found` });
        continue;
      }

      if (!zipEntries.has(filename.toLowerCase())) {
        errors.push({ row: rowNum, sku, filename, category: 'fileMissingInZip', error: `File "${filename}" not found in ZIP` });
        continue;
      }

      // Category format check
      const categoryCode = productMap.get(sku).categoryId?.categoryId;
      if (!categoryCode || !/^[A-Z]{2}-\d{8}$/.test(categoryCode)) {
        errors.push({ row: rowNum, sku, filename, category: 'invalidCategory', error: `Product category is invalid or missing (expected XX-XXXXXXXX format, got "${categoryCode}")` });
        continue;
      }

      // Duplicate row detection (same sku + filename)
      const dedupKey = `${sku}::${filename.toLowerCase()}`;
      if (seenSkuFile.has(dedupKey)) {
        warnings.push({ row: rowNum, sku, filename, category: 'duplicateRows', error: `Duplicate row — SKU "${sku}" + file "${filename}" already seen earlier in this CSV. This row is skipped.` });
        continue;
      }
      seenSkuFile.add(dedupKey);

      // 5-image cap enforcement
      const existingCount = existingImageCounts.get(sku) || 0;
      const batchCount = batchImageCount.get(sku) || 0;
      if (existingCount + batchCount >= 5) {
        errors.push({ row: rowNum, sku, filename, category: 'imageLimitExceeded', error: `Product already has ${existingCount} image(s) and ${batchCount} pending in this batch — max is 5. This row is rejected.` });
        continue;
      }
      batchImageCount.set(sku, batchCount + 1);

      // Primary-conflict detection: only first isPrimary=true per SKU is kept as primary
      if (isPrimary) {
        if (skuHasPrimary.has(sku)) {
          warnings.push({ row: rowNum, sku, filename, category: 'primaryConflicts', error: `SKU "${sku}" already has a primary image assigned in this batch. This row's IsPrimary has been downgraded to false.` });
          isPrimary = false;
        } else {
          skuHasPrimary.add(sku);
        }
      }

      referencedFiles.add(filename.toLowerCase());
      valid.push({ row: rowNum, sku, filename, isPrimary, productId: productMap.get(sku)._id.toString(), categoryId: categoryCode });
    }

    // Orphaned file detection: ZIP entries not referenced by any valid/invalid CSV row
    const orphanedFiles = [];
    for (const zipEntry of zipEntries) {
      const ext = path.extname(zipEntry).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) continue; // skip non-image files (e.g. __MACOSX)
      if (!referencedFiles.has(zipEntry)) {
        orphanedFiles.push({ filename: zipEntry, category: 'orphanedFiles', error: `File "${zipEntry}" is in the ZIP but not referenced by any CSV row. It will be ignored.` });
      }
    }

    const validationId = uuidv4();
    validationStore.set(validationId, { valid, errors, warnings, orphanedFiles, zipPath: zipFile.path, createdAt: Date.now() });

    res.json({
      validationId,
      summary: {
        total: rows.length,
        valid: valid.length,
        skuNotFound:        errors.filter(e => e.category === 'skuNotFound').length,
        fileMissingInZip:   errors.filter(e => e.category === 'fileMissingInZip').length,
        invalidCategory:    errors.filter(e => e.category === 'invalidCategory').length,
        imageLimitExceeded: errors.filter(e => e.category === 'imageLimitExceeded').length,
        duplicateRows:      warnings.filter(w => w.category === 'duplicateRows').length,
        primaryConflicts:   warnings.filter(w => w.category === 'primaryConflicts').length,
        orphanedFiles:      orphanedFiles.length
      },
      errors,
      warnings: [...warnings, ...orphanedFiles]
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const executeBulkUpload = async (req, res) => {
  const { validationId } = req.body;
  if (!validationId) return res.status(400).json({ error: 'validationId is required' });

  const validation = validationStore.get(validationId);
  if (!validation) return res.status(404).json({ error: 'Validation not found or expired' });
  if (validation.valid.length === 0) return res.status(400).json({ error: 'No valid entries to process' });

  const jobId = uuidv4();
  const job = {
    jobId,
    status: 'processing',
    total: validation.valid.length,
    processed: 0,
    succeeded: 0,
    failed: 0,
    failures: [],
    createdAt: Date.now()
  };
  jobStore.set(jobId, job);

  res.status(202).json({ jobId, message: 'Bulk upload started', total: job.total });

  // Background processing
  (async () => {
    const zip = new AdmZip(validation.zipPath);
    const limit = pLimit(5);

    await Promise.all(validation.valid.map(entry => limit(async () => {
      const { sku, filename, productId, categoryId } = entry;
      try {
        const zipEntry = zip.getEntries().find(e => e.entryName.toLowerCase() === filename.toLowerCase());
        if (!zipEntry) throw new Error(`File not found in ZIP: ${filename}`);

        const fileBuffer = zipEntry.getData();
        const contentType = filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

        const { uploadUrl, key, imageUrls } = await getPresignedUploadUrl({
          categoryId,
          productId,
          fileName: filename,
          contentType
        });

        await axios.put(uploadUrl, fileBuffer, { headers: { 'Content-Type': contentType } });

        const imagePrefix = key.replace(/\.[^/.]+$/, '');
        await confirmProductImage({
          productId,
          imagePrefix,
          imageUrls,
          isPrimary: entry.isPrimary,
          uploadedBy: null
        });

        job.succeeded++;
      } catch (err) {
        const detail = err.response?.data || err.message;
        console.error(`[BulkUpload] FAILED SKU=${sku} file=${filename}:`, JSON.stringify(detail));
        job.failed++;
        job.failures.push({ sku, filename, error: err.message, detail });
      } finally {
        job.processed++;
      }
    })));

    job.status = 'completed';
  })().catch(err => {
    job.status = 'failed';
    job.error = err.message;
  });
};

const getBulkUploadStatus = (req, res) => {
  const job = jobStore.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found or expired' });
  res.json(job);
};

module.exports = { validateBulkUpload, executeBulkUpload, getBulkUploadStatus };
