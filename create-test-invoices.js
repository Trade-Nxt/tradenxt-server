const mongoose = require('mongoose');
require('dotenv').config();

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: String,
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
  amount: Number,
  status: { type: String, default: 'pending' },
  dueDate: Date,
  createdAt: { type: Date, default: Date.now }
});

const Invoice = mongoose.model('Invoice', invoiceSchema);

async function createTestInvoices() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
  
  const customers = await mongoose.connection.db.collection('customers').find().toArray();
  
  if (customers.length > 0) {
    await Invoice.create([
      {
        invoiceNumber: 'INV-001',
        customerId: customers[0]._id,
        amount: 15000,
        status: 'pending',
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      },
      {
        invoiceNumber: 'INV-002', 
        customerId: customers[0]._id,
        amount: 25000,
        status: 'paid',
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
      }
    ]);
    console.log('✅ Test invoices created');
  }
  
  mongoose.connection.close();
}

createTestInvoices();