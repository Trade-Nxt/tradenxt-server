const mongoose = require('mongoose');

/**
 * Migration: Drop old customerId+vendorId compound unique index from InvoiceSetting
 * and remove vendorId field from existing documents.
 * The new schema uses customerId-only unique index.
 */
async function migrateInvoiceSettings() {
  const db = mongoose.connection.db;
  if (!db) return;

  const collectionName = 'invoicesettings';
  const collections = await db.listCollections({ name: collectionName }).toArray();
  if (collections.length === 0) return;

  const collection = db.collection(collectionName);

  // Drop old compound index if it exists
  try {
    const indexes = await collection.indexes();
    const oldIndex = indexes.find(idx => idx.key?.customerId && idx.key?.vendorId);
    if (oldIndex) {
      await collection.dropIndex(oldIndex.name);
      console.log('[Migration] Dropped old customerId+vendorId index from InvoiceSetting');
    }
  } catch (err) {
    // Index may not exist, that's fine
  }

  // Remove vendorId field from all documents
  const result = await collection.updateMany(
    { vendorId: { $exists: true } },
    { $unset: { vendorId: '' } }
  );
  if (result.modifiedCount > 0) {
    console.log(`[Migration] Removed vendorId from ${result.modifiedCount} InvoiceSetting documents`);
  }

  // Deduplicate: if multiple settings exist for same customerId, keep the latest
  const pipeline = [
    { $sort: { updatedAt: -1 } },
    { $group: { _id: '$customerId', latestId: { $first: '$_id' }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } }
  ];
  const duplicates = await collection.aggregate(pipeline).toArray();
  for (const dup of duplicates) {
    await collection.deleteMany({ customerId: dup._id, _id: { $ne: dup.latestId } });
    console.log(`[Migration] Removed ${dup.count - 1} duplicate InvoiceSetting(s) for customer ${dup._id}`);
  }
}

module.exports = migrateInvoiceSettings;
