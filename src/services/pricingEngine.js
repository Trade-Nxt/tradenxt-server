const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const Product = require('../models/Product');

class PricingEngine {
  static async calculatePrice(customerId, productId, quantity) {
    try {
      const product = await Product.findById(productId);
      if (!product) {
        throw new Error('Product not found');
      }

      const catalogEntry = await CustomerProductCatalog.findOne({
        customerId,
        productId,
        isActive: true
      });

      const unitPrice = catalogEntry ? catalogEntry.customPrice : product.pricing.basePrice;
      const gstAmount = unitPrice * (product.pricing.gstRate / 100);
      const totalPrice = (unitPrice + gstAmount) * quantity;

      return {
        productId,
        sku: product.sku,
        name: product.name,
        quantity,
        unitPrice,
        gstRate: product.pricing.gstRate,
        gstAmount: gstAmount * quantity,
        totalPrice
      };
    } catch (error) {
      throw new Error(`Price calculation failed: ${error.message}`);
    }
  }

  static async calculateBulkPricing(customerId, items) {
    const results = [];
    for (const item of items) {
      const pricing = await this.calculatePrice(customerId, item.productId, item.quantity);
      results.push(pricing);
    }

    return {
      items: results,
      summary: {
        subtotal: results.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0),
        totalGst: results.reduce((sum, item) => sum + item.gstAmount, 0),
        grandTotal: results.reduce((sum, item) => sum + item.totalPrice, 0)
      }
    };
  }
}

module.exports = PricingEngine;