/**
 * Migration: Fix users where role and userType are out of sync
 * 
 * Usage:
 *   node scripts/fix-branch-central-admins.js                    # fix all mismatched users
 *   node scripts/fix-branch-central-admins.js user@example.com   # fix specific user(s)
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env.development') });
const mongoose = require('mongoose');
const User = require('../src/models/User');
const connectDB = require('../src/config/database');

async function main() {
  await connectDB();

  const specificEmails = process.argv.slice(2);

  // Find users where role !== userType
  let query = { $expr: { $ne: ['$role', '$userType'] }, userType: { $ne: 'vendor' } };
  if (specificEmails.length > 0) {
    query.email = { $in: specificEmails.map(e => e.toLowerCase().trim()) };
  }

  const users = await User.find(query).select('email firstName lastName role userType branchId');

  if (users.length === 0) {
    console.log('No mismatched users found.');
    await mongoose.disconnect();
    process.exit(0);
  }

  console.log(`Found ${users.length} user(s) with role/userType mismatch:\n`);
  users.forEach(u => {
    console.log(`  ${u.email} — role: ${u.role}, userType: ${u.userType}`);
  });

  console.log('\nSyncing userType to match role...\n');

  let updated = 0;
  for (const u of users) {
    await User.updateOne({ _id: u._id }, { $set: { userType: u.role } });
    updated++;
  }

  console.log(`Fixed ${updated} user(s). userType now matches role for all.`);
  await mongoose.disconnect();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
