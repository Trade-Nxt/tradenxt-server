/**
 * Fix Vendor Scoring — recalculates all vendor scores.
 * 
 * Uses the same env loading as app.js:
 * - AWS (dev/uat): MONGODB_URI injected via ECS task definition / env vars (takes priority)
 * - Local: falls back to .env.local file
 * 
 * Run: node scripts/fixVendorScoring.js
 * Or:  NODE_ENV=development node scripts/fixVendorScoring.js
 */

const path = require('path');
const env = process.env.NODE_ENV || 'local';
require('dotenv').config({ path: path.resolve(__dirname, '..', `.env.${env}`), override: false });

const mongoose = require('mongoose');
const { recalculateAllVendorScores } = require('../src/services/vendorScoringService');

async function main() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('No MONGODB_URI found. Set NODE_ENV or provide the variable directly.');
    process.exit(1);
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log(`[DB] Connected (${env})\n`);

  const results = await recalculateAllVendorScores();

  for (const r of results) {
    console.log(`[${r.vendorCode}] ${r.vendorScore} pts | completed: ${r.completedOrders} | onTime: ${r.onTimeDeliveryRate}% | sla: ${r.slaComplianceRate}%`);
  }

  console.log(`\n[DONE] ${results.length} vendors recalculated`);
  await mongoose.disconnect();
}

main().catch(err => {
  console.error('Fatal error:', err.message || err);
  process.exit(1);
});
