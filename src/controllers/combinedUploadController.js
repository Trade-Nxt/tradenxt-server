const Category = require('../models/Category');
const Product = require('../models/Product');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const Customer = require('../models/Customer');
const XLSX = require('xlsx');

const UNIT_MAP = {
  piece: 'piece', pcs: 'piece', unit: 'piece',
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  litre: 'liter', liter: 'liter', l: 'liter', ml: 'liter',
  meter: 'meter', m: 'meter',
  box: 'box',
  set: 'set',
  ream: 'piece', roll: 'piece', pair: 'piece', pack: 'piece',
  pad: 'piece', packet: 'piece', can: 'piece', bottle: 'piece',
  jar: 'piece', cup: 'piece', kit: 'piece', gram: 'piece',
};

const normalizeUnit = (raw) => {
  const key = String(raw).toLowerCase().trim();
  return UNIT_MAP[key] || 'piece';
};

const normalizeCategoryId = (id) => {
  const match = String(id).trim().toUpperCase().match(/^([A-Z]{2})-(\d+)$/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(8, '0')}`;
};

const assignToAllCustomers = async (productId, basePrice) => {
  const customers = await Customer.find({ isActive: true }).select('_id').lean();
  const ops = customers.map(c => ({
    updateOne: {
      filter: { customerId: c._id, productId },
      update: { $setOnInsert: { customerId: c._id, productId, customPrice: basePrice, isActive: true } },
      upsert: true
    }
  }));
  if (ops.length) await CustomerProductCatalog.bulkWrite(ops);
};

const combinedExcelUpload = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Please upload an .xlsx file.' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rows.length === 0) {
      return res.status(400).json({ error: 'Excel file is empty.' });
    }

    // Detect columns dynamically
    const cols = Object.keys(rows[0]);
    const colMap = {
      categoryId: cols.find(c => /category.?id/i.test(c)),
      level1: cols.find(c => /level.?1/i.test(c)),
      level2: cols.find(c => /level.?2/i.test(c)),
      level3: cols.find(c => /level.?3/i.test(c)),
      level4: cols.find(c => /level.?4/i.test(c)),
      uom: cols.find(c => /^uom$/i.test(c)),
      typicalPackage: cols.find(c => /typical.?package/i.test(c)),
      targetSegment: cols.find(c => /target.?segment/i.test(c)),
      hsnCode: cols.find(c => /hsn/i.test(c)),
    };

    const required = ['categoryId', 'level1', 'level2', 'level3', 'level4', 'hsnCode'];
    const missing = required.filter(k => !colMap[k]);
    if (missing.length) {
      return res.status(400).json({
        error: `Could not detect required columns: ${missing.join(', ')}. Expected: Category_ID, Level_1, Level_2, Level_3, Level_4, HSN_Code`
      });
    }

    // Pre-load existing categories
    const existingCats = new Map(
      (await Category.find().lean()).map(c => [c.categoryId, c._id])
    );

    // Pre-load existing product names to skip duplicates
    const existingProducts = new Set(
      (await Product.find({ isActive: true }).select('name').lean()).map(p => p.name.toLowerCase())
    );

    const results = {
      categories: { created: 0, skipped: 0, errors: [] },
      products: { created: 0, skipped: 0, errors: [] },
    };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const rawId = row[colMap.categoryId];
      const level1 = String(row[colMap.level1] || '').trim();
      const level2 = String(row[colMap.level2] || '').trim();
      const level3 = String(row[colMap.level3] || '').trim();
      const level4 = String(row[colMap.level4] || '').trim();
      const rawHsn = String(row[colMap.hsnCode] || '').trim();
      const rawUom = colMap.uom ? String(row[colMap.uom] || '').trim() : '';

      if (!rawId || !level1 || !level2 || !level3 || !rawHsn) {
        results.categories.errors.push({ row: rowNum, error: 'Missing required category fields', data: row });
        continue;
      }

      const categoryId = normalizeCategoryId(rawId);
      if (!categoryId) {
        results.categories.errors.push({ row: rowNum, error: `Invalid Category ID format "${rawId}"`, data: row });
        continue;
      }

      const hsnCode = rawHsn.replace(/\D/g, '').padStart(8, '0');
      if (!/^\d{8}$/.test(hsnCode)) {
        results.categories.errors.push({ row: rowNum, error: `Invalid HSN Code "${rawHsn}"`, data: row });
        continue;
      }

      // --- Create or skip category ---
      let catMongoId = existingCats.get(categoryId);
      if (!catMongoId) {
        try {
          const cat = new Category({ categoryId, level1MainCategory: level1, level2SubCategory: level2, level3ProductType: level3, hsnCode });
          await cat.save();
          catMongoId = cat._id;
          existingCats.set(categoryId, catMongoId);
          results.categories.created++;
        } catch (err) {
          results.categories.errors.push({ row: rowNum, error: err.message, data: row });
          continue;
        }
      } else {
        results.categories.skipped++;
      }

      // --- Create product from Level_4_Variant ---
      if (!level4) {
        // No product variant on this row, skip product creation
        continue;
      }

      const productName = level4;
      if (existingProducts.has(productName.toLowerCase())) {
        results.products.skipped++;
        continue;
      }

      try {
        const unit = normalizeUnit(rawUom);
        const typicalPkg = colMap.typicalPackage ? String(row[colMap.typicalPackage] || '').trim() : '';
        const product = new Product({
          name: productName,
          description: typicalPkg || undefined,
          categoryId: catMongoId,
          pricing: { basePrice: 0, gstRate: 18, hsnCode },
          inventory: { unit },
        });
        await product.save();
        existingProducts.add(productName.toLowerCase());
        await assignToAllCustomers(product._id, 0);
        results.products.created++;
      } catch (err) {
        results.products.errors.push({ row: rowNum, error: err.message, data: row });
      }
    }

    res.json({
      message: `Upload complete. Categories: ${results.categories.created} created, ${results.categories.skipped} skipped. Products: ${results.products.created} created, ${results.products.skipped} skipped.`,
      totalRows: rows.length,
      results,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const downloadCombinedTemplate = (req, res) => {
  const wb = XLSX.utils.book_new();
  const headers = ['Category_ID', 'Level_1_Main_Category', 'Level_2_Sub_Category', 'Level_3_Product_Type', 'Level_4_Variant', 'UOM', 'Typical_Package', 'Target_Segment', 'HSN_Code_Reference'];
  const sample = [
    'OS-00000001', 'Office Stationery', 'Writing Instruments', 'Pens', 'Ball Point Pen', 'Piece', 'Box of 10', 'All', '96081010',
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
  XLSX.utils.book_append_sheet(wb, ws, 'Combined');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=combined_upload_template.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
};

module.exports = { combinedExcelUpload, downloadCombinedTemplate };
