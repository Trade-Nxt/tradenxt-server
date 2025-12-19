const CustomerProductCatalog = require('../models/CustomerProductCatalog');

const createCatalogEntry = async (req, res) => {
  try {
    const entry = new CustomerProductCatalog(req.body);
    await entry.save();
    const populated = await CustomerProductCatalog.findById(entry._id)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku');
    res.status(201).json({ message: 'Catalog entry created successfully', entry: populated });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const getCatalogEntries = async (req, res) => {
  try {
    const { customerId, productId, page = 1, limit = 10 } = req.query;
    const query = {};
    if (customerId) query.customerId = customerId;
    if (productId) query.productId = productId;

    const entries = await CustomerProductCatalog.find(query)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await CustomerProductCatalog.countDocuments(query);

    res.json({
      entries,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCatalogEntry = async (req, res) => {
  try {
    const entry = await CustomerProductCatalog.findById(req.params.id)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku');
    if (!entry) {
      return res.status(404).json({ error: 'Catalog entry not found' });
    }
    res.json(entry);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateCatalogEntry = async (req, res) => {
  try {
    const entry = await CustomerProductCatalog.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('customerId', 'companyName customerCode')
     .populate('productId', 'name sku');
    if (!entry) {
      return res.status(404).json({ error: 'Catalog entry not found' });
    }
    res.json({ message: 'Catalog entry updated successfully', entry });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteCatalogEntry = async (req, res) => {
  try {
    const entry = await CustomerProductCatalog.findByIdAndDelete(req.params.id);
    if (!entry) {
      return res.status(404).json({ error: 'Catalog entry not found' });
    }
    res.json({ message: 'Catalog entry deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const toggleActivation = async (req, res) => {
  try {
    const entry = await CustomerProductCatalog.findById(req.params.id);
    if (!entry) {
      return res.status(404).json({ error: 'Catalog entry not found' });
    }
    entry.isActive = !entry.isActive;
    await entry.save();
    const populated = await CustomerProductCatalog.findById(entry._id)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku');
    res.json({ message: `Catalog entry ${entry.isActive ? 'activated' : 'deactivated'} successfully`, entry: populated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  createCatalogEntry,
  getCatalogEntries,
  getCatalogEntry,
  updateCatalogEntry,
  deleteCatalogEntry,
  toggleActivation
};