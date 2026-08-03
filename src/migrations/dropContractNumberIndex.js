async function dropContractNumberIndex() {
  try {
    const mongoose = require('mongoose');
    const col = mongoose.connection.collection('vendorratecontracts');
    const indexes = await col.indexes();
    const hasIndex = indexes.some(i => i.name === 'contractNumber_1');
    if (hasIndex) {
      await col.dropIndex('contractNumber_1');
      console.log('[Migration] Dropped stale contractNumber_1 index from vendorratecontracts');
    }
  } catch (err) {
    if (err.code !== 27) console.warn('[Migration] dropContractNumberIndex:', err.message);
  }
}

module.exports = dropContractNumberIndex;
