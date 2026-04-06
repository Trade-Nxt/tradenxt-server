const HSN = require('../models/HSN');

const lookupHSN = async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.status(400).json({ success: false, message: 'code query param is required' });

    const hsn = await HSN.findOne({ hsnCode: code, isActive: true });
    if (!hsn) return res.status(404).json({ success: false, message: 'HSN code not found' });

    res.json({ success: true, data: { hsnCode: hsn.hsnCode, description: hsn.description, gstRate: hsn.gstRate, category: hsn.category } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const searchHSN = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) return res.status(400).json({ success: false, message: 'q must be at least 2 characters' });

    let results;
    if (/^\d+$/.test(q)) {
      results = await HSN.find({ hsnCode: { $regex: `^${q}` }, isActive: true })
        .select('hsnCode description gstRate category')
        .limit(10);
    } else {
      results = await HSN.find({ $text: { $search: q }, isActive: true })
        .select('hsnCode description gstRate category')
        .limit(10);
    }

    res.json({
      success: true,
      data: results,
      ...(results.length === 0 && { message: 'No HSN codes found' })
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getAllHSN = async (req, res) => {
  try {
    const { category, gstRate, isActive, page = 1, limit = 20 } = req.query;
    const query = {};
    if (category) query.category = category;
    if (gstRate !== undefined) query.gstRate = Number(gstRate);
    if (isActive !== undefined) query.isActive = isActive === 'true';

    const total = await HSN.countDocuments(query);
    const data = await HSN.find(query)
      .sort({ hsnCode: 1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit));

    res.json({ success: true, data, pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / Number(limit)) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createHSN = async (req, res) => {
  try {
    const { hsnCode, description, gstRate, category } = req.body;
    if (!hsnCode || !description || gstRate === undefined) {
      return res.status(400).json({ success: false, message: 'hsnCode, description, and gstRate are required' });
    }

    const exists = await HSN.findOne({ hsnCode });
    if (exists) return res.status(409).json({ success: false, message: 'HSN code already exists' });

    const hsn = await HSN.create({ hsnCode, description, gstRate, category });
    res.status(201).json({ success: true, data: hsn });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

const updateHSN = async (req, res) => {
  try {
    const { description, gstRate, category, isActive } = req.body;
    const update = {};
    if (description !== undefined) update.description = description;
    if (gstRate !== undefined) update.gstRate = gstRate;
    if (category !== undefined) update.category = category;
    if (isActive !== undefined) update.isActive = isActive;

    const hsn = await HSN.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!hsn) return res.status(404).json({ success: false, message: 'HSN not found' });

    res.json({ success: true, data: hsn });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

module.exports = { lookupHSN, searchHSN, getAllHSN, createHSN, updateHSN };
