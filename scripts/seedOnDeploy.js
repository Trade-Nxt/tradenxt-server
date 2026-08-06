/**
 * Runs on deploy for development and uat environments only.
 * Clears all data and seeds demo data.
 */
require('dotenv').config();

const env = process.env.NODE_ENV;

if (env !== 'development' && env !== 'uat') {
  console.log(`⏭  Skipping seed — NODE_ENV is "${env}"`);
  process.exit(0);
}

console.log(`🌱 Seeding demo data for environment: ${env}`);
require('./seedDemoReadyData');
