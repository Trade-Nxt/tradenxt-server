/**
 * Migration: Drop old global unique email index on users collection.
 * The new compound index (email + vendorClientId) is defined in the User model.
 * Run once on startup — safe to re-run (no-ops if index already dropped).
 */
const mongoose = require('mongoose');

async function dropOldEmailIndex() {
  try {
    const collection = mongoose.connection.collection('users');
    const indexes = await collection.indexes();
    const emailIndex = indexes.find(idx => idx.name === 'email_1');
    if (emailIndex) {
      await collection.dropIndex('email_1');
      console.log('[Migration] Dropped old unique email_1 index from users collection');
    }
  } catch (err) {
    // Index may not exist — that's fine
    if (err.code !== 27) { // 27 = IndexNotFound
      console.error('[Migration] Error dropping email_1 index:', err.message);
    }
  }
}

module.exports = dropOldEmailIndex;
