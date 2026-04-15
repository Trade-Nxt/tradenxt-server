const { compareVendors, compareVendorsForOrder } = require('../services/vendorComparisonService');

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
