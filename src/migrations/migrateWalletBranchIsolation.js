/**
 * Migration: Branch Wallet Isolation
 *
 * Before: One EscrowWallet per Customer (all branches share it), branchId field doesn't exist.
 * After:  One EscrowWallet per (Customer, branchId) — null branchId = HQ wallet.
 *
 * What this does:
 *  1. Adds branchId: null to all existing client wallets (marks them as HQ wallets).
 *  2. Drops the old unique index on (ownerType, ownerId) and ensures the new one
 *     on (ownerType, ownerId, branchId) exists.
 *
 * Run once: node src/migrations/migrateWalletBranchIsolation.js
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const col = mongoose.connection.collection('escrowwallets');

  // 1. Set branchId: null on all documents that don't have it yet
  const result = await col.updateMany(
    { branchId: { $exists: false } },
    { $set: { branchId: null } }
  );
  console.log(`Set branchId: null on ${result.modifiedCount} wallets`);

  // 2. Drop old unique index (ownerType, ownerId) if it exists
  try {
    await col.dropIndex('ownerType_1_ownerId_1');
    console.log('Dropped old index ownerType_1_ownerId_1');
  } catch (e) {
    console.log('Old index not found or already dropped:', e.message);
  }

  // 3. Create new unique index (ownerType, ownerId, branchId)
  await col.createIndex(
    { ownerType: 1, ownerId: 1, branchId: 1 },
    { unique: true, sparse: true, name: 'ownerType_1_ownerId_1_branchId_1' }
  );
  console.log('Created new index ownerType_1_ownerId_1_branchId_1');

  await mongoose.disconnect();
  console.log('Migration complete.');
}

run().catch(err => { console.error(err); process.exit(1); });
