/**
 * One-time fix: create missing VendorOrders for approved orders
 * that have vendors assigned but no corresponding VendorOrder.
 *
 * Usage: node scripts/fixMissingVendorOrders.js
 */
require('dotenv').config({ path: '.env.local' });
const mongoose = require('mongoose');
const Order = require('./src/models/Order');
const VendorOrder = require('./src/models/VendorOrder');
const vendorOrderService = require('./src/services/vendorOrderService');

async function fix() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  // Find approved orders that have vendors assigned
  const orders = await Order.find({
    status: 'approved',
    'vendors.0': { $exists: true },
    childOrderIds: { $size: 0 }
  }).lean();

  console.log(`Found ${orders.length} approved order(s) with vendor assignments`);

  for (const order of orders) {
    for (const assignment of order.vendors) {
      const existing = await VendorOrder.findOne({ orderId: order._id, vendorId: assignment.vendorId });
      if (!existing) {
        console.log(`Creating VendorOrder for order ${order.orderNumber} → vendor ${assignment.vendorId}`);
        // createFromApprovedOrder expects a Mongoose document
        const fullOrder = await Order.findById(order._id);
        await vendorOrderService.createFromApprovedOrder(fullOrder);
        console.log(`  ✓ Done`);
      } else {
        console.log(`  Order ${order.orderNumber} already has VendorOrder — skipping`);
      }
    }
  }

  await mongoose.disconnect();
  console.log('Done');
}

fix().catch(err => { console.error(err); process.exit(1); });
