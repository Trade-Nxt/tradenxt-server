require('dotenv').config();
const mongoose = require('mongoose');
const Order = require('../src/models/Order');
const Invoice = require('../src/models/Invoice');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';

async function generateMissingInvoices() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find approved orders without invoices
    const ordersWithoutInvoices = await Order.find({
      status: 'approved',
      invoiceId: null
    });

    console.log(`Found ${ordersWithoutInvoices.length} approved orders without invoices`);

    for (const order of ordersWithoutInvoices) {
      try {
        // Create invoice
        const invoiceData = {
          orderId: order._id,
          invoiceDate: new Date(),
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
          amount: order.totals?.grandTotal || 0,
          paymentTerms: 'Net 30',
          notes: 'Auto-generated invoice',
          generatedBy: order.placedBy,
          status: 'sent'
        };

        // Add customerId only if it exists
        if (order.customerId) {
          invoiceData.customerId = order.customerId;
        }

        // Add branchId only if it exists
        if (order.branchId) {
          invoiceData.branchId = order.branchId;
        }

        const invoice = new Invoice(invoiceData);
        await invoice.save();

        // Update order with invoice reference
        order.invoiceId = invoice._id;
        order.invoiceStatus = 'generated';
        await order.save();

        console.log(`✓ Generated invoice for order: ${order.orderNumber}`);
      } catch (error) {
        console.error(`❌ Failed to generate invoice for order ${order.orderNumber}:`, error.message);
      }
    }

    console.log('\n🎉 Invoice generation completed!');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Done!');
  }
}

generateMissingInvoices();