/**
 * Migration: Simplify VendorRateCard documents
 * - Removes: customerId, cityPricing, bulkSlabs, approvalNote, approvedBy, approvedAt
 * - Migrates: approvalStatus → status ('active'/'inactive', everything else → 'inactive')
 *
 * Run: node scripts/migrateVendorRateCards.js
 */

require('dotenv').config({ path: '.env.local' });
const mongoose = require('mongoose');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const collection = mongoose.connection.collection('vendorratecards');

  // 1. Migrate approvalStatus → status
  const statusResult = await collection.updateMany(
    { approvalStatus: { $exists: true } },
    [
      {
        $set: {
          status: {
            $cond: {
              if: { $eq: ['$approvalStatus', 'active'] },
              then: 'active',
              else: 'inactive'
            }
          }
        }
      }
    ]
  );
  console.log(`Migrated approvalStatus → status: ${statusResult.modifiedCount} documents`);

  // 2. Remove obsolete fields
  const unsetResult = await collection.updateMany(
    {},
    {
      $unset: {
        customerId: '',
        cityPricing: '',
        bulkSlabs: '',
        approvalStatus: '',
        approvalNote: '',
        approvedBy: '',
        approvedAt: ''
      }
    }
  );
  console.log(`Removed obsolete fields: ${unsetResult.modifiedCount} documents`);

  await mongoose.disconnect();
  console.log('Migration complete.');
}

run().catch(err => { console.error(err); process.exit(1); });
