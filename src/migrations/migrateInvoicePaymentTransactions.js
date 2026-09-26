const mongoose = require('mongoose');

/**
 * Migration: Fix wallet transactions created by markClientPaid that used
 * referenceType 'order_payment' with a consolidated invoice ID as referenceId.
 * These should be referenceType 'invoice_payment' with referenceModel 'Invoice'.
 * Also fixes transactions that were previously set to referenceId: null by the first migration pass.
 * Strategy: any order_payment transaction whose referenceId is NOT a real Order is an invoice payment.
 */
async function migrateInvoicePaymentTransactions() {
  const db = mongoose.connection.db;
  if (!db) return;

  const txnCollection = db.collection('wallettransactions');
  const orderCollection = db.collection('orders');
  const paymentCollection = db.collection('clientpayments');

  // ── Pass 1: fix order_payment txns whose referenceId is not a real Order ──
  const candidates = await txnCollection
    .find({ referenceType: 'order_payment', referenceId: { $ne: null } })
    .toArray();

  if (candidates.length > 0) {
    const refIds = candidates.map(t => t.referenceId);
    const realOrders = await orderCollection
      .find({ _id: { $in: refIds } }, { projection: { _id: 1 } })
      .toArray();
    const realOrderIdSet = new Set(realOrders.map(o => o._id.toString()));
    const toFix = candidates.filter(t => !realOrderIdSet.has(t.referenceId.toString()));

    if (toFix.length > 0) {
      const ids = toFix.map(t => t._id);
      const result = await txnCollection.updateMany(
        { _id: { $in: ids } },
        { $set: { referenceType: 'invoice_payment' } }
      );
      if (result.modifiedCount > 0) {
        console.log(`[Migration] Fixed ${result.modifiedCount} wallet transaction(s): order_payment → invoice_payment`);
      }
    }
  }

  // ── Pass 2: fix invoice_payment txns with null referenceId — restore from ClientPayment ──
  const nullRefTxns = await txnCollection
    .find({ referenceType: 'invoice_payment', referenceId: null })
    .toArray();

  if (nullRefTxns.length > 0) {
    for (const txn of nullRefTxns) {
      // Find the ClientPayment for this wallet's customer around the same time
      const payment = await paymentCollection.findOne(
        { status: 'paid', paidAt: { $gte: new Date(txn.createdAt.getTime() - 5000), $lte: new Date(txn.createdAt.getTime() + 5000) } }
      );
      if (payment?.consolidatedInvoiceId) {
        await txnCollection.updateOne(
          { _id: txn._id },
          { $set: { referenceId: payment.consolidatedInvoiceId, description: `Invoice payment - ₹${payment.totalDue?.toFixed(2) || ''}` } }
        );
      }
    }
    console.log(`[Migration] Restored referenceId for ${nullRefTxns.length} invoice_payment transaction(s)`);
  }

  // ── Pass 3: unset stale referenceModel field if it exists ──
  await txnCollection.updateMany(
    { referenceModel: { $exists: true } },
    { $unset: { referenceModel: '' } }
  );
}

module.exports = migrateInvoicePaymentTransactions;
