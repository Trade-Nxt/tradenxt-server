const { compareVendors, compareVendorsForOrder, compareVendorsByCategory, compareVendorsByCity, WEIGHTS } = require('../services/vendorComparisonService');
const PDFDocument = require('pdfkit');

// Download scoring methodology PDF
exports.downloadScoringPdf = async (req, res) => {
  try {
    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=vendor-scoring-methodology.pdf');
    doc.pipe(res);

    doc.fontSize(22).font('Helvetica-Bold').text('Vendor Scoring Methodology', { align: 'center' });
    doc.moveDown();
    doc.fontSize(11).font('Helvetica').text('This document explains how TradeNXT calculates vendor scores for comparison and recommendation.', { align: 'center' });
    doc.moveDown(2);

    doc.fontSize(14).font('Helvetica-Bold').text('Scoring Criteria & Weights (Product-wise)');
    doc.moveDown(0.5);
    const criteria = [
      { name: 'Price Competitiveness', weight: WEIGHTS.PRICE * 100, desc: 'Lower price relative to a baseline (₹10,000) yields a higher score. Normalized 0-100.' },
      { name: 'Lead Time', weight: WEIGHTS.LEAD_TIME * 100, desc: 'Shorter lead time = higher score. 1 day = 100, 3 days = 90, 5 = 75, 7 = 60, 10 = 40, 14 = 20.' },
      { name: 'On-Time Delivery Rate', weight: WEIGHTS.ON_TIME_DELIVERY * 100, desc: 'Percentage of orders delivered on or before promised date (0-100).' },
      { name: 'Average Rating', weight: WEIGHTS.RATING * 100, desc: 'Vendor rating out of 5, converted to percentage scale (rating/5 * 100).' },
      { name: 'SLA Compliance', weight: WEIGHTS.SLA_COMPLIANCE * 100, desc: 'Percentage of SLA terms met by the vendor (0-100).' }
    ];
    criteria.forEach(c => {
      doc.fontSize(11).font('Helvetica-Bold').text(`${c.name} — ${c.weight}%`);
      doc.fontSize(10).font('Helvetica').text(c.desc);
      doc.moveDown(0.5);
    });

    doc.moveDown();
    doc.fontSize(14).font('Helvetica-Bold').text('Total Score Calculation');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text('Total Score = (Price Score × 0.35) + (Lead Time Score × 0.20) + (On-Time Delivery × 0.20) + (Rating Score × 0.15) + (SLA Score × 0.10)');
    doc.moveDown();
    doc.text('Vendors are ranked by total score (descending). The highest scoring vendor is the recommended choice.');

    doc.moveDown(2);
    doc.fontSize(14).font('Helvetica-Bold').text('Category-wise & City-wise Comparison');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text('When comparing without a specific product (by category or city), pricing is excluded and weights are redistributed:');
    doc.moveDown(0.5);
    doc.text('• Lead Time: 30%');
    doc.text('• On-Time Delivery: 30%');
    doc.text('• Rating: 20%');
    doc.text('• SLA Compliance: 20%');

    doc.moveDown(2);
    doc.fontSize(14).font('Helvetica-Bold').text('Price Source Priority');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text('1. Rate Contract (locked price) — highest priority');
    doc.text('2. Rate Card (effective price for city/quantity) — fallback');
    doc.text('3. No pricing available — vendor still ranked on non-price factors');

    doc.moveDown(2);
    doc.fontSize(9).font('Helvetica').fillColor('#666').text(`Generated on ${new Date().toLocaleDateString('en-IN')}`, { align: 'right' });

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Compare vendors for a single product
exports.compareForProduct = async (req, res) => {
  try {
    const { productId, city, state, pincode, quantity } = req.query;

    if (!productId) {
      return res.status(400).json({ success: false, error: 'productId is required' });
    }

    const result = await compareVendors({
      productId,
      city: city || '',
      state: state || '',
      pincode: pincode || '',
      quantity: parseInt(quantity) || 1
    });

    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Compare vendors for multiple products (order-level)
exports.compareForOrder = async (req, res) => {
  try {
    const { items, city, state, pincode } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'items array is required with at least one { productId, quantity }' });
    }

    const result = await compareVendorsForOrder(
      items,
      city || '',
      state || '',
      pincode || ''
    );

    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Compare vendors by category
exports.compareByCategory = async (req, res) => {
  try {
    const { categoryId, city, state, pincode } = req.query;
    if (!categoryId) return res.status(400).json({ success: false, error: 'categoryId is required' });

    const result = await compareVendorsByCategory({ categoryId, city: city || '', state: state || '', pincode: pincode || '' });
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Compare vendors by city
exports.compareByCity = async (req, res) => {
  try {
    const { city } = req.query;
    if (!city) return res.status(400).json({ success: false, error: 'city is required' });

    const result = await compareVendorsByCity({ city });
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get distinct serviceable cities from vendor mappings
exports.getServiceableCities = async (req, res) => {
  try {
    const VendorMapping = require('../models/VendorMapping');
    const cities = await VendorMapping.distinct('serviceableLocations.cities', { isActive: true });
    res.json({ success: true, data: cities.filter(Boolean).sort() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
