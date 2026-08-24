/**
 * Seed script — recreates the exact live data (with orders, invoices, payments).
 * Run: node scripts/seedFullData.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

if (process.env.NODE_ENV === 'production') {
  console.error('❌ Seed script is blocked in production. Exiting.');
  process.exit(1);
}

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');
const Vendor = require('../src/models/Vendor');
const VendorMapping = require('../src/models/VendorMapping');
const InvoiceSetting = require('../src/models/InvoiceSetting');
const EscrowWallet = require('../src/models/EscrowWallet');
const Budget = require('../src/models/Budget');
const ClientRateCard = require('../src/models/ClientRateCard');
const VendorRateCard = require('../src/models/VendorRateCard');


const runSeed = async () => {
  // Drop all collections to ensure a clean slate
  const collections = await mongoose.connection.db.collections();
  await Promise.all(
    collections
      .filter(c => !c.collectionName.startsWith('system.'))
      .map(c => c.drop().catch(e => { if (e.code !== 26) throw e; }))
  );
  console.log('🗑️  Cleared all collections');

  // ══════════════════════════════════════════════════════════════════════════
  // CATEGORIES (232)
  // ══════════════════════════════════════════════════════════════════════════

  const categories = await Category.create([
    { categoryId: 'CH-00000001', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Bathroom Cleaner (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000002', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Hard Surface Cleaner & Teapol (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000003', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Glass Cleaner (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000004', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Furniture Maintainer (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000005', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Liquid Air Freshener (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000006', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Toilet Bowl Cleaner (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000007', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Floor Cleaner (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000008', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Steel Polish (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000009', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Bathroom Hard Water Cleaner (Diversey)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000010', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Taski TR 101', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000011', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Taski TR 103', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000012', level1MainCategory: 'Chemicals', level2SubCategory: 'Institutional Cleaning Chemicals (Diversey)', level3ProductType: 'Sumo D-7', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000013', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Toilet & Surface Cleaners', level3ProductType: 'Toilet Cleaner (Harpic)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000014', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Toilet & Surface Cleaners', level3ProductType: 'Bathroom Cleaner (Red Harpic)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000015', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Toilet & Surface Cleaners', level3ProductType: 'Glass Cleaner (Colin)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000016', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Toilet & Surface Cleaners', level3ProductType: 'Floor/Surface Cleaner (Lizol)', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000017', level1MainCategory: 'Chemicals', level2SubCategory: 'Generic/Unbranded Cleaners', level3ProductType: 'Toilet & Surface Cleaner - Generic', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000018', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Air Fresheners', level3ProductType: 'Air Freshener Block/Cube (Odonil)', hsnCode: '33074900', isActive: true },
    { categoryId: 'CH-00000019', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Air Fresheners', level3ProductType: 'Air Freshener Spray', hsnCode: '33074900', isActive: true },
    { categoryId: 'CH-00000020', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Air Fresheners', level3ProductType: 'Air Freshener Hanging/Zipper (Odonil)', hsnCode: '33074900', isActive: true },
    { categoryId: 'CH-00000021', level1MainCategory: 'Chemicals', level2SubCategory: 'Branded Air Fresheners', level3ProductType: 'Air Freshener Gel/Matic (Godrej Aer)', hsnCode: '33074900', isActive: true },
    { categoryId: 'CH-00000022', level1MainCategory: 'Chemicals', level2SubCategory: 'Insecticides', level3ProductType: 'Insect Repellent/Killer (HIT/All Out)', hsnCode: '38089191', isActive: true },
    { categoryId: 'CH-00000023', level1MainCategory: 'Chemicals', level2SubCategory: 'Dishwashing Products', level3ProductType: 'Dishwash Liquid', hsnCode: '34022090', isActive: true },
    { categoryId: 'CH-00000024', level1MainCategory: 'Chemicals', level2SubCategory: 'Solvents', level3ProductType: 'Thinner', hsnCode: '38140090', isActive: true },
    { categoryId: 'EP-00000001', level1MainCategory: 'Electrical Products', level2SubCategory: 'Cables & Wires', level3ProductType: 'Electric Cable', hsnCode: '85444990', isActive: true },
    { categoryId: 'EP-00000002', level1MainCategory: 'Electrical Products', level2SubCategory: 'Cables & Wires', level3ProductType: 'PVC Insulated Wire', hsnCode: '85444990', isActive: true },
    { categoryId: 'EP-00000003', level1MainCategory: 'Electrical Products', level2SubCategory: 'Cable Accessories', level3ProductType: 'Aluminium Ferrule', hsnCode: '85369090', isActive: true },
    { categoryId: 'EP-00000004', level1MainCategory: 'Electrical Products', level2SubCategory: 'Cable Accessories', level3ProductType: 'Cable Tie', hsnCode: '39262090', isActive: true },
    { categoryId: 'EP-00000005', level1MainCategory: 'Electrical Products', level2SubCategory: 'Cable Accessories', level3ProductType: 'Copper Cable Lugs', hsnCode: '85369090', isActive: true },
    { categoryId: 'EP-00000006', level1MainCategory: 'Electrical Products', level2SubCategory: 'Testing & Measuring Instruments', level3ProductType: 'Digital Multi Meter', hsnCode: '90303390', isActive: true },
    { categoryId: 'EP-00000007', level1MainCategory: 'Electrical Products', level2SubCategory: 'Switchgear & Protection', level3ProductType: 'L&T MCB', hsnCode: '85362000', isActive: true },
    { categoryId: 'EP-00000008', level1MainCategory: 'Electrical Products', level2SubCategory: 'Switchgear & Protection', level3ProductType: 'Industrial Socket Panel', hsnCode: '85369090', isActive: true },
    { categoryId: 'EP-00000009', level1MainCategory: 'Electrical Products', level2SubCategory: 'Lighting', level3ProductType: 'LED Flood Light', hsnCode: '94054090', isActive: true },
    { categoryId: 'EP-00000010', level1MainCategory: 'Electrical Products', level2SubCategory: 'Sockets & Plugs', level3ProductType: 'Top Socket', hsnCode: '85366900', isActive: true },
    { categoryId: 'EP-00000011', level1MainCategory: 'Electrical Products', level2SubCategory: 'Sockets & Plugs', level3ProductType: 'Trishul Top Socket', hsnCode: '85366900', isActive: true },
    { categoryId: 'EP-00000012', level1MainCategory: 'Electrical Products', level2SubCategory: 'Cable Accessories', level3ProductType: 'PVC Electric Tape', hsnCode: '39199090', isActive: true },
    { categoryId: 'EP-00000013', level1MainCategory: 'Electrical Products', level2SubCategory: 'Batteries', level3ProductType: 'Dry Cell Battery (AA)', hsnCode: '85065000', isActive: true },
    { categoryId: 'GS-00000001', level1MainCategory: 'Gift Sets', level2SubCategory: 'Standard Corporate Gift Sets', level3ProductType: 'Mug, Notebook & Pen Gift Set', hsnCode: '49019900', isActive: true },
    { categoryId: 'GS-00000002', level1MainCategory: 'Gift Sets', level2SubCategory: 'Premium Gift Sets', level3ProductType: 'Ceramic Gift Set', hsnCode: '49019900', isActive: true },
    { categoryId: 'GS-00000003', level1MainCategory: 'Gift Sets', level2SubCategory: 'Premium Gift Sets', level3ProductType: '5-Piece Gift Set', hsnCode: '49019900', isActive: true },
    { categoryId: 'GW-00000001', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Regulators & Gauges', level3ProductType: 'Gas Regulator - Single Meter Single Stage', hsnCode: '84813090', isActive: true },
    { categoryId: 'GW-00000002', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Regulators & Gauges', level3ProductType: 'Gas Regulator - Double Meter Single Stage', hsnCode: '84813090', isActive: true },
    { categoryId: 'GW-00000003', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Torches & Nozzles', level3ProductType: 'Gas Cutting Torch', hsnCode: '84679900', isActive: true },
    { categoryId: 'GW-00000004', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Torches & Nozzles', level3ProductType: 'Gas Cutting Nozzle', hsnCode: '84679900', isActive: true },
    { categoryId: 'GW-00000005', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Hoses & Safety Accessories', level3ProductType: 'Eropia Back Fire Arrestor', hsnCode: '84819090', isActive: true },
    { categoryId: 'GW-00000006', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Hoses & Safety Accessories', level3ProductType: 'Eropia Gas Hose Pipe', hsnCode: '39173990', isActive: true },
    { categoryId: 'GW-00000007', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Hoses & Safety Accessories', level3ProductType: 'Hose Clamp', hsnCode: '73079990', isActive: true },
    { categoryId: 'GW-00000008', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Welding Accessories', level3ProductType: 'Gas Welding Lighter', hsnCode: '36050000', isActive: true },
    { categoryId: 'GW-00000009', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Welding Accessories', level3ProductType: 'Gas Cylinder Key Hero', hsnCode: '82055900', isActive: true },
    { categoryId: 'GW-00000010', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Welding Accessories', level3ProductType: 'LPG Adapter', hsnCode: '84818090', isActive: true },
    { categoryId: 'GW-00000011', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Regulators & Gauges', level3ProductType: 'CO2 Regulator / Flow Meter', hsnCode: '90262000', isActive: true },
    { categoryId: 'GW-00000012', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Regulators & Gauges', level3ProductType: 'Pressure Gauge H Guru', hsnCode: '90262000', isActive: true },
    { categoryId: 'GW-00000013', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Torches & Nozzles', level3ProductType: 'Argon Torch', hsnCode: '85151900', isActive: true },
    { categoryId: 'GW-00000014', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Electrodes & Consumables', level3ProductType: 'Tungsten Electrode', hsnCode: '85159000', isActive: true },
    { categoryId: 'GW-00000015', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Torches & Nozzles', level3ProductType: 'Ceramic Nozzle', hsnCode: '69091900', isActive: true },
    { categoryId: 'GW-00000016', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'Torches & Nozzles', level3ProductType: 'Conical Nozzle', hsnCode: '69091900', isActive: true },
    { categoryId: 'GW-00000017', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'MIG Welding Equipment', level3ProductType: 'MIG Welding Machine', hsnCode: '85152900', isActive: true },
    { categoryId: 'GW-00000018', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'MIG Welding Equipment', level3ProductType: 'Mig Torch 36 KD', hsnCode: '85159000', isActive: true },
    { categoryId: 'GW-00000019', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'MIG Welding Equipment', level3ProductType: 'Mig Wire', hsnCode: '72299090', isActive: true },
    { categoryId: 'GW-00000020', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'MIG Welding Equipment', level3ProductType: 'Cable Connector', hsnCode: '85369090', isActive: true },
    { categoryId: 'GW-00000021', level1MainCategory: 'Gas Welding Equipment', level2SubCategory: 'MIG Welding Equipment', level3ProductType: 'Liner', hsnCode: '85159000', isActive: true },
    { categoryId: 'HE-00000001', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Brooms', level3ProductType: 'Broom', hsnCode: '96031000', isActive: true },
    { categoryId: 'HE-00000002', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Wipers & Brushes', level3ProductType: 'Wiper / Brush', hsnCode: '96039000', isActive: true },
    { categoryId: 'HE-00000003', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Dust Control & Spray Bottles', level3ProductType: 'Dust Control / Spray Bottle', hsnCode: '96039000', isActive: true },
    { categoryId: 'HE-00000004', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Scrubbers & Pads', level3ProductType: 'Scrubber / Scotch Pad / Sponge', hsnCode: '68053000', isActive: true },
    { categoryId: 'HE-00000005', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Dispensers & Fixtures', level3ProductType: 'Soap Dispenser', hsnCode: '39249090', isActive: true },
    { categoryId: 'HE-00000006', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Bins & Containers', level3ProductType: 'Dustbin (Steel)', hsnCode: '73239390', isActive: true },
    { categoryId: 'HE-00000007', level1MainCategory: 'Housekeeping Equipment', level2SubCategory: 'Disposables', level3ProductType: 'Disposable Pantry Cap', hsnCode: '63079090', isActive: true },
    { categoryId: 'HN-00000001', level1MainCategory: 'Hand Tools', level2SubCategory: 'Wrenches & Spanners', level3ProductType: 'Adjustable Wrench', hsnCode: '82041200', isActive: true },
    { categoryId: 'HN-00000002', level1MainCategory: 'Hand Tools', level2SubCategory: 'Wrenches & Spanners', level3ProductType: 'Air Impact Wrench', hsnCode: '84672900', isActive: true },
    { categoryId: 'HN-00000003', level1MainCategory: 'Hand Tools', level2SubCategory: 'Wrenches & Spanners', level3ProductType: 'Chain Pipe Wrench', hsnCode: '82041200', isActive: true },
    { categoryId: 'HN-00000004', level1MainCategory: 'Hand Tools', level2SubCategory: 'Wrenches & Spanners', level3ProductType: 'Double Open & Ring Spanners', hsnCode: '82041100', isActive: true },
    { categoryId: 'HN-00000005', level1MainCategory: 'Hand Tools', level2SubCategory: 'Wrenches & Spanners', level3ProductType: 'Slogging Spanner', hsnCode: '82041200', isActive: true },
    { categoryId: 'HN-00000006', level1MainCategory: 'Hand Tools', level2SubCategory: 'Wrenches & Spanners', level3ProductType: 'Torque Wrench', hsnCode: '82041200', isActive: true },
    { categoryId: 'HN-00000007', level1MainCategory: 'Hand Tools', level2SubCategory: 'Sockets & Ratchets', level3ProductType: 'Reversible Ratchet Handle', hsnCode: '82042000', isActive: true },
    { categoryId: 'HN-00000008', level1MainCategory: 'Hand Tools', level2SubCategory: 'Pliers & Cutters', level3ProductType: 'Combination Plier', hsnCode: '82035000', isActive: true },
    { categoryId: 'HN-00000009', level1MainCategory: 'Hand Tools', level2SubCategory: 'Pliers & Cutters', level3ProductType: 'Nose Plier', hsnCode: '82035000', isActive: true },
    { categoryId: 'HN-00000010', level1MainCategory: 'Hand Tools', level2SubCategory: 'Pliers & Cutters', level3ProductType: 'Wire Stripper', hsnCode: '82032000', isActive: true },
    { categoryId: 'HN-00000011', level1MainCategory: 'Hand Tools', level2SubCategory: 'Sockets & Ratchets', level3ProductType: 'Allen Key Set', hsnCode: '82059000', isActive: true },
    { categoryId: 'HN-00000012', level1MainCategory: 'Hand Tools', level2SubCategory: 'Sockets & Ratchets', level3ProductType: 'Drive Hex Sockets Set', hsnCode: '82042000', isActive: true },
    { categoryId: 'HN-00000013', level1MainCategory: 'Hand Tools', level2SubCategory: 'Screwdrivers', level3ProductType: 'Screw Drivers', hsnCode: '82059090', isActive: true },
    { categoryId: 'HN-00000014', level1MainCategory: 'Hand Tools', level2SubCategory: 'Screwdrivers', level3ProductType: 'Screwdriver Set', hsnCode: '82059090', isActive: true },
    { categoryId: 'HN-00000015', level1MainCategory: 'Hand Tools', level2SubCategory: 'Measuring & Marking Tools', level3ProductType: 'Filler Gauge', hsnCode: '90319090', isActive: true },
    { categoryId: 'HN-00000016', level1MainCategory: 'Hand Tools', level2SubCategory: 'Measuring & Marking Tools', level3ProductType: 'Outside Micrometer', hsnCode: '90317090', isActive: true },
    { categoryId: 'HN-00000017', level1MainCategory: 'Hand Tools', level2SubCategory: 'Measuring & Marking Tools', level3ProductType: 'Try Square', hsnCode: '90173090', isActive: true },
    { categoryId: 'HN-00000018', level1MainCategory: 'Hand Tools', level2SubCategory: 'Measuring & Marking Tools', level3ProductType: 'Number Punch', hsnCode: '82055100', isActive: true },
    { categoryId: 'HN-00000019', level1MainCategory: 'Hand Tools', level2SubCategory: 'Filing & Finishing Tools', level3ProductType: 'Flat File Bastard', hsnCode: '82032000', isActive: true },
    { categoryId: 'HN-00000020', level1MainCategory: 'Hand Tools', level2SubCategory: 'Striking Tools', level3ProductType: 'Claw Hammer', hsnCode: '82051000', isActive: true },
    { categoryId: 'HN-00000021', level1MainCategory: 'Hand Tools', level2SubCategory: 'Lifting & Lubrication Tools', level3ProductType: 'Hydraulic Jack', hsnCode: '84254200', isActive: true },
    { categoryId: 'HN-00000022', level1MainCategory: 'Hand Tools', level2SubCategory: 'Lifting & Lubrication Tools', level3ProductType: 'Grease Gun', hsnCode: '84241000', isActive: true },
    { categoryId: 'HN-00000023', level1MainCategory: 'Hand Tools', level2SubCategory: 'Cutting Tools', level3ProductType: 'Hexaframe and Hexablade', hsnCode: '82029900', isActive: true },
    { categoryId: 'HN-00000024', level1MainCategory: 'Hand Tools', level2SubCategory: 'Clamping Tools', level3ProductType: 'Pipe Vice', hsnCode: '82055900', isActive: true },
    { categoryId: 'HN-00000025', level1MainCategory: 'Hand Tools', level2SubCategory: 'Scrapers', level3ProductType: 'Glass Scraper', hsnCode: '82054000', isActive: true },
    { categoryId: 'HP-00000001', level1MainCategory: 'Hand Wash & Phenyls', level2SubCategory: 'Hand Wash', level3ProductType: 'Liquid Hand Wash', hsnCode: '34013000', isActive: true },
    { categoryId: 'HP-00000002', level1MainCategory: 'Hand Wash & Phenyls', level2SubCategory: 'Phenyls & Disinfectants', level3ProductType: 'Phenyl / Disinfectant Floor Cleaner', hsnCode: '38089400', isActive: true },
    { categoryId: 'HP-00000003', level1MainCategory: 'Hand Wash & Phenyls', level2SubCategory: 'Industrial Acids', level3ProductType: 'Hydrochloric Acid', hsnCode: '28061000', isActive: true },
    { categoryId: 'HP-00000004', level1MainCategory: 'Hand Wash & Phenyls', level2SubCategory: 'Washing Powder', level3ProductType: 'Detergent Washing Powder', hsnCode: '34022090', isActive: true },
    { categoryId: 'HP-00000005', level1MainCategory: 'Hand Wash & Phenyls', level2SubCategory: 'Bar Soap', level3ProductType: 'Bar Soap', hsnCode: '34011190', isActive: true },
    { categoryId: 'HW-00000001', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Ladders', level3ProductType: 'Aluminium Ladder', hsnCode: '76109090', isActive: true },
    { categoryId: 'HW-00000002', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Fasteners', level3ProductType: 'Anchor Fastener', hsnCode: '73181590', isActive: true },
    { categoryId: 'HW-00000003', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Fasteners', level3ProductType: 'Unbrako Nut Bolt', hsnCode: '73181590', isActive: true },
    { categoryId: 'HW-00000005', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Lifting & Rigging Hardware', level3ProductType: 'Shackle / Turn Buckle', hsnCode: '73259990', isActive: true },
    { categoryId: 'HW-00000006', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Valves', level3ProductType: 'Auto Drain Valve Half Inch', hsnCode: '84818090', isActive: true },
    { categoryId: 'HW-00000007', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Valves', level3ProductType: 'Butterfly Valve', hsnCode: '84818090', isActive: true },
    { categoryId: 'HW-00000008', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Valves', level3ProductType: 'S.S Ball Valve', hsnCode: '84818090', isActive: true },
    { categoryId: 'HW-00000009', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Valves', level3ProductType: 'Solenoid Valve', hsnCode: '85059090', isActive: true },
    { categoryId: 'HW-00000010', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Measuring Instruments', level3ProductType: 'Auto Level with Stand', hsnCode: '90151000', isActive: true },
    { categoryId: 'HW-00000011', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Measuring Instruments', level3ProductType: 'Vernier Caliper Manual', hsnCode: '90173090', isActive: true },
    { categoryId: 'HW-00000013', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Measuring Instruments', level3ProductType: 'Measuring Tape', hsnCode: '90171000', isActive: true },
    { categoryId: 'HW-00000014', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Measuring Instruments', level3ProductType: 'Spirit / Precision Level', hsnCode: '90173090', isActive: true },
    { categoryId: 'HW-00000015', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Measuring Instruments', level3ProductType: 'Freemans Rodo Meter', hsnCode: '90173090', isActive: true },
    { categoryId: 'HW-00000016', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Measuring Instruments', level3ProductType: 'Freemans Oil Dip Tape 15mtr SS', hsnCode: '90171000', isActive: true },
    { categoryId: 'HW-00000017', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Lifting & Rigging Hardware', level3ProductType: 'Gas Cylinder Key Chain Block 5 Ton', hsnCode: '84256900', isActive: true },
    { categoryId: 'HW-00000018', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Lifting & Rigging Hardware', level3ProductType: 'Webbing Sling', hsnCode: '63079090', isActive: true },
    { categoryId: 'HW-00000019', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Gaskets & Seals', level3ProductType: 'Champion Gasket', hsnCode: '84841090', isActive: true },
    { categoryId: 'HW-00000020', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Emery Paper', hsnCode: '68052000', isActive: true },
    { categoryId: 'HW-00000021', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Wire Brush', hsnCode: '96039000', isActive: true },
    { categoryId: 'HW-00000022', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Painting Supplies', level3ProductType: 'Paint Brush', hsnCode: '96031090', isActive: true },
    { categoryId: 'HW-00000023', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Ropes & Tapes', level3ProductType: 'PP Rope', hsnCode: '56079090', isActive: true },
    { categoryId: 'HW-00000024', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Ropes & Tapes', level3ProductType: 'Floor Marking Tape', hsnCode: '39191090', isActive: true },
    { categoryId: 'HW-00000025', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Spray Equipment', level3ProductType: 'Spray Gun', hsnCode: '84243090', isActive: true },
    { categoryId: 'HW-00000026', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Spray Equipment', level3ProductType: 'Nozzle P80', hsnCode: '84818090', isActive: true },
    { categoryId: 'HW-00000027', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Cleaning Cloth & Gloves', level3ProductType: 'Cleaning Cloth / Rubber Gloves', hsnCode: '63079090', isActive: true },
    { categoryId: 'HW-00000028', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Cutting Tools', level3ProductType: 'Chisel Set 500x500-5-400x400', hsnCode: '82059090', isActive: true },
    { categoryId: 'HW-00000029', level1MainCategory: 'Hardware & Fasteners', level2SubCategory: 'Cutting Tools', level3ProductType: 'Freemans Snap Off Cutter', hsnCode: '82141000', isActive: true },
    { categoryId: 'KW-00000001', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Machines', level3ProductType: 'Arc Welding Machine', hsnCode: '85152900', isActive: true },
    { categoryId: 'KW-00000002', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Machines', level3ProductType: 'Plasma Welding Machine', hsnCode: '85152900', isActive: true },
    { categoryId: 'KW-00000003', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Machines', level3ProductType: 'Pug Machine', hsnCode: '84679900', isActive: true },
    { categoryId: 'KW-00000004', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Machines', level3ProductType: 'Portable Electrode Oven 5 Kg', hsnCode: '85169000', isActive: true },
    { categoryId: 'KW-00000005', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Accessories', level3ProductType: 'Eropia Welding Holder KD-00001000', hsnCode: '85159000', isActive: true },
    { categoryId: 'KW-00000006', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Accessories', level3ProductType: 'Welding Machine Earth Clamp', hsnCode: '85159000', isActive: true },
    { categoryId: 'KW-00000007', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Accessories', level3ProductType: 'Eropia Welding Cable', hsnCode: '85444990', isActive: true },
    { categoryId: 'KW-00000008', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Consumables', level3ProductType: 'Welding Electrode', hsnCode: '83111000', isActive: true },
    { categoryId: 'KW-00000009', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Consumables', level3ProductType: 'S.S Filler Wire', hsnCode: '72229090', isActive: true },
    { categoryId: 'KW-00000010', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Consumables', level3ProductType: 'Pianowire', hsnCode: '72179090', isActive: true },
    { categoryId: 'KW-00000011', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Accessories', level3ProductType: 'Welding Head Screen', hsnCode: '90049090', isActive: true },
    { categoryId: 'KW-00000012', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Accessories', level3ProductType: 'Welding Glass', hsnCode: '70071900', isActive: true },
    { categoryId: 'KW-00000013', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Machine Spare Parts', level3ProductType: 'Armature', hsnCode: '85030090', isActive: true },
    { categoryId: 'KW-00000014', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Machine Spare Parts', level3ProductType: 'Field Coil', hsnCode: '85030090', isActive: true },
    { categoryId: 'KW-00000015', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Welding Machines', level3ProductType: 'Needle Vibrator', hsnCode: '84798990', isActive: true },
    { categoryId: 'KW-00000016', level1MainCategory: 'Welding Machines & Accessories', level2SubCategory: 'Maintenance Products', level3ProductType: 'Checkmate Spray', hsnCode: '38089190', isActive: true },
    { categoryId: 'MP-00000001', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Cylinders', level3ProductType: 'Oxygen Gas Cylinder', hsnCode: '73110090', isActive: true },
    { categoryId: 'MP-00000002', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Cylinders', level3ProductType: 'Aluminium Gas Cylinders', hsnCode: '76129090', isActive: true },
    { categoryId: 'MP-00000003', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Oxygen Delivery Equipment', level3ProductType: 'Oxygen Concentrator', hsnCode: '90192090', isActive: true },
    { categoryId: 'MP-00000004', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Oxygen Delivery Equipment', level3ProductType: 'Oxygen Mask', hsnCode: '90192090', isActive: true },
    { categoryId: 'MP-00000005', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Pipes & Manifolds', level3ProductType: 'Oxygen Gas Filling Pipe', hsnCode: '39173990', isActive: true },
    { categoryId: 'MP-00000006', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Pipes & Manifolds', level3ProductType: 'Oxygen Gas Manifold', hsnCode: '73269090', isActive: true },
    { categoryId: 'MP-00000007', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Flow Meters & Regulators', level3ProductType: 'Medical Oxygen Flow Meter', hsnCode: '90262000', isActive: true },
    { categoryId: 'MP-00000008', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Flow Meters & Regulators', level3ProductType: 'Bottle Flow Meter', hsnCode: '90262000', isActive: true },
    { categoryId: 'MP-00000009', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Flow Meters & Regulators', level3ProductType: 'Mox Regulator', hsnCode: '84813090', isActive: true },
    { categoryId: 'MP-00000010', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Valves', level3ProductType: 'Medical Valves Pin Index', hsnCode: '84813090', isActive: true },
    { categoryId: 'MP-00000011', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Valves', level3ProductType: 'Oxygen Cylinder Valve', hsnCode: '84813090', isActive: true },
    { categoryId: 'MP-00000012', level1MainCategory: 'Medical Oxygen Equipment', level2SubCategory: 'Cylinders', level3ProductType: 'B-Type Cylinder Trolley', hsnCode: '87168090', isActive: true },
    { categoryId: 'PT-00000001', level1MainCategory: 'Power Tools', level2SubCategory: 'Grinders', level3ProductType: 'Bosch Grinder', hsnCode: '84672200', isActive: true },
    { categoryId: 'PT-00000002', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Bosch Cutting Wheel', hsnCode: '68042290', isActive: true },
    { categoryId: 'PT-00000003', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Bosch Grinding Wheel AG7', hsnCode: '68042100', isActive: true },
    { categoryId: 'PT-00000004', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Buffing Wheel', hsnCode: '68042290', isActive: true },
    { categoryId: 'PT-00000005', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Cup Wire Brush', hsnCode: '96039000', isActive: true },
    { categoryId: 'PT-00000006', level1MainCategory: 'Power Tools', level2SubCategory: 'Drilling Machines', level3ProductType: 'Impact Drill Machine 13mm', hsnCode: '84672900', isActive: true },
    { categoryId: 'PT-00000007', level1MainCategory: 'Power Tools', level2SubCategory: 'Drilling Machines', level3ProductType: 'Magnetic Drill Machine', hsnCode: '84672900', isActive: true },
    { categoryId: 'PT-00000008', level1MainCategory: 'Power Tools', level2SubCategory: 'Drill Bits & Cutters', level3ProductType: 'Broach Cutter', hsnCode: '82079090', isActive: true },
    { categoryId: 'PT-00000009', level1MainCategory: 'Power Tools', level2SubCategory: 'Drill Bits & Cutters', level3ProductType: 'Holesaw Cutter', hsnCode: '82079090', isActive: true },
    { categoryId: 'PT-00000010', level1MainCategory: 'Power Tools', level2SubCategory: 'Drill Bits & Cutters', level3ProductType: 'Hammer Drill Bits', hsnCode: '82079090', isActive: true },
    { categoryId: 'PT-00000011', level1MainCategory: 'Power Tools', level2SubCategory: 'Drilling Machines', level3ProductType: 'Drill Chuck', hsnCode: '84662090', isActive: true },
    { categoryId: 'PT-00000012', level1MainCategory: 'Power Tools', level2SubCategory: 'Drill Bits & Cutters', level3ProductType: 'Wooddrill Bit', hsnCode: '82079010', isActive: true },
    { categoryId: 'PT-00000013', level1MainCategory: 'Power Tools', level2SubCategory: 'Cutting Machines', level3ProductType: 'Cutoff Machine', hsnCode: '84679900', isActive: true },
    { categoryId: 'PT-00000014', level1MainCategory: 'Power Tools', level2SubCategory: 'Cutting Machines', level3ProductType: 'Marbel Cutter', hsnCode: '84672200', isActive: true },
    { categoryId: 'PT-00000015', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'TCT Blade', hsnCode: '82029900', isActive: true },
    { categoryId: 'PT-00000016', level1MainCategory: 'Power Tools', level2SubCategory: 'Specialty Power Tools', level3ProductType: 'Chain Saw', hsnCode: '84672900', isActive: true },
    { categoryId: 'PT-00000017', level1MainCategory: 'Power Tools', level2SubCategory: 'Spare Parts', level3ProductType: 'Armature (Power Tools)', hsnCode: '85030090', isActive: true },
    { categoryId: 'PT-00000018', level1MainCategory: 'Power Tools', level2SubCategory: 'Spare Parts', level3ProductType: 'Carbon Brush', hsnCode: '85452000', isActive: true },
    { categoryId: 'PT-00000019', level1MainCategory: 'Power Tools', level2SubCategory: 'Spare Parts', level3ProductType: 'Field Coil (Power Tools)', hsnCode: '85030090', isActive: true },
    { categoryId: 'PT-00000020', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Chisels', hsnCode: '82059090', isActive: true },
    { categoryId: 'PT-00000021', level1MainCategory: 'Power Tools', level2SubCategory: 'Abrasives & Consumables', level3ProductType: 'Mounted Bits', hsnCode: '82079090', isActive: true },
    { categoryId: 'PT-00000022', level1MainCategory: 'Power Tools', level2SubCategory: 'Specialty Power Tools', level3ProductType: 'Electric Blower', hsnCode: '84145990', isActive: true },
    { categoryId: 'PT-00000023', level1MainCategory: 'Power Tools', level2SubCategory: 'Specialty Power Tools', level3ProductType: 'Demolition Hammer', hsnCode: '84679900', isActive: true },
    { categoryId: 'PT-00000024', level1MainCategory: 'Power Tools', level2SubCategory: 'Specialty Power Tools', level3ProductType: 'Vibrator for Concrete', hsnCode: '84798990', isActive: true },
    { categoryId: 'PT-00000025', level1MainCategory: 'Power Tools', level2SubCategory: 'Specialty Power Tools', level3ProductType: 'Silicon Gun', hsnCode: '84243090', isActive: true },
    { categoryId: 'RT-00000001', level1MainCategory: 'Rolls & Tissues', level2SubCategory: 'Toilet Roll', level3ProductType: 'Toilet Roll', hsnCode: '48181090', isActive: true },
    { categoryId: 'RT-00000002', level1MainCategory: 'Rolls & Tissues', level2SubCategory: 'M-Fold Tissue', level3ProductType: 'M-Fold Tissue', hsnCode: '48181090', isActive: true },
    { categoryId: 'RT-00000003', level1MainCategory: 'Rolls & Tissues', level2SubCategory: 'Napkin Paper', level3ProductType: 'Napkin / Tissue Paper', hsnCode: '48181090', isActive: true },
    { categoryId: 'RT-00000004', level1MainCategory: 'Rolls & Tissues', level2SubCategory: 'Tissue Box', level3ProductType: 'Tissue Box / C-Fold', hsnCode: '48181090', isActive: true },
    { categoryId: 'RT-00000005', level1MainCategory: 'Rolls & Tissues', level2SubCategory: 'Towels & Linen', level3ProductType: 'Hand Towel', hsnCode: '63026000', isActive: true },
    { categoryId: 'SF-00000001', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Body Protection', level3ProductType: 'Boiler Suit (Dangri)', hsnCode: '62113990', isActive: true },
    { categoryId: 'SF-00000002', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Head Protection', level3ProductType: 'Safety Helmet', hsnCode: '65119090', isActive: true },
    { categoryId: 'SF-00000003', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Body Protection', level3ProductType: 'Safety Jacket', hsnCode: '62113990', isActive: true },
    { categoryId: 'SF-00000004', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Fall Protection', level3ProductType: 'Safety Belt Full Body Double Rope', hsnCode: '84831090', isActive: true },
    { categoryId: 'SF-00000005', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Eye & Face Protection', level3ProductType: 'Safety Goggles', hsnCode: '90049090', isActive: true },
    { categoryId: 'SF-00000006', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Eye & Face Protection', level3ProductType: 'Honeywell Full Face Mask', hsnCode: '90049090', isActive: true },
    { categoryId: 'SF-00000007', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Hand Protection', level3ProductType: 'Leather Hand Gloves Red', hsnCode: '39261090', isActive: true },
    { categoryId: 'SF-00000008', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Hand Protection', level3ProductType: 'Hand Gloves Dotted', hsnCode: '39261090', isActive: true },
    { categoryId: 'SF-00000009', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Hand Protection', level3ProductType: 'Hand Gloves PVC Coated', hsnCode: '39261090', isActive: true },
    { categoryId: 'SF-00000010', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Body Protection', level3ProductType: 'Leather Hand Sleeves', hsnCode: '39261090', isActive: true },
    { categoryId: 'SF-00000011', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Body Protection', level3ProductType: 'Leather Shoulder Pad', hsnCode: '39261090', isActive: true },
    { categoryId: 'SF-00000012', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Footwear', level3ProductType: 'Safety Shoes', hsnCode: '64011090', isActive: true },
    { categoryId: 'SF-00000013', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Footwear', level3ProductType: 'Gum Boot', hsnCode: '64011010', isActive: true },
    { categoryId: 'SF-00000014', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Body Protection', level3ProductType: 'Leg Guard Leather', hsnCode: '39261090', isActive: true },
    { categoryId: 'SF-00000015', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Fire Safety', level3ProductType: 'Fire Cylinder', hsnCode: '84243000', isActive: true },
    { categoryId: 'SF-00000016', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Fire Safety', level3ProductType: 'Fire Blanket', hsnCode: '70199090', isActive: true },
    { categoryId: 'SF-00000017', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Site Safety', level3ProductType: 'Caution Tape', hsnCode: '39239090', isActive: true },
    { categoryId: 'SF-00000018', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Site Safety', level3ProductType: 'Safety Cone', hsnCode: '39239090', isActive: true },
    { categoryId: 'SF-00000019', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Site Safety', level3ProductType: 'Safety Net', hsnCode: '56079090', isActive: true },
    { categoryId: 'SF-00000020', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Site Safety', level3ProductType: 'Cylinder Safety Guard', hsnCode: '73269090', isActive: true },
    { categoryId: 'SF-00000021', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Respiratory Protection', level3ProductType: 'Safety Mask', hsnCode: '63079090', isActive: true },
    { categoryId: 'ST-00000001', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Agricultural & Masonry Tools', level3ProductType: 'Agricultural Belcha', hsnCode: '82011000', isActive: true },
    { categoryId: 'ST-00000002', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Agricultural & Masonry Tools', level3ProductType: 'Agricultural Karni', hsnCode: '82019000', isActive: true },
    { categoryId: 'ST-00000003', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Agricultural & Masonry Tools', level3ProductType: 'Agricultural Phawda', hsnCode: '82011000', isActive: true },
    { categoryId: 'ST-00000004', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Aggregates', level3ProductType: 'Blackstone 20mm', hsnCode: '25171000', isActive: true },
    { categoryId: 'ST-00000005', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Building Materials', level3ProductType: 'Bricks', hsnCode: '69010090', isActive: true },
    { categoryId: 'ST-00000006', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Building Materials', level3ProductType: 'Cement', hsnCode: '25232990', isActive: true },
    { categoryId: 'ST-00000007', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Aggregates', level3ProductType: 'Coarse Sand', hsnCode: '25051090', isActive: true },
    { categoryId: 'ST-00000008', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Timber & Boards', level3ProductType: 'Plywood', hsnCode: '44121090', isActive: true },
    { categoryId: 'ST-00000009', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Timber & Boards', level3ProductType: 'Swan Timber', hsnCode: '44039990', isActive: true },
    { categoryId: 'ST-00000010', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Steel & Metal Sections', level3ProductType: 'M.S Angle', hsnCode: '72163100', isActive: true },
    { categoryId: 'ST-00000011', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Steel & Metal Sections', level3ProductType: 'M.S Binding Wire', hsnCode: '72179090', isActive: true },
    { categoryId: 'ST-00000012', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Steel & Metal Sections', level3ProductType: 'M.S Channels', hsnCode: '72163200', isActive: true },
    { categoryId: 'ST-00000013', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Steel & Metal Sections', level3ProductType: 'M.S Flat', hsnCode: '72164000', isActive: true },
    { categoryId: 'ST-00000014', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Pipes & Fittings', level3ProductType: 'S.S Pipe 304', hsnCode: '73042990', isActive: true },
    { categoryId: 'ST-00000015', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Steel & Metal Sections', level3ProductType: 'TMT Bars', hsnCode: '72142000', isActive: true },
    { categoryId: 'ST-00000016', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Fasteners', level3ProductType: 'Iron Nails', hsnCode: '73170090', isActive: true },
    { categoryId: 'ST-00000017', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Agricultural & Masonry Tools', level3ProductType: 'Iron Tasla', hsnCode: '73239390', isActive: true },
    { categoryId: 'ST-00000018', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Pipes & Fittings', level3ProductType: 'UPVC and CPVC Pipes and Fittings', hsnCode: '39172390', isActive: true },
    { categoryId: 'ST-00000019', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Construction Equipment', level3ProductType: 'Concrete Mixer Machine', hsnCode: '84742090', isActive: true },
    { categoryId: 'ST-00000020', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Construction Equipment', level3ProductType: 'Concrete Cube Moulds', hsnCode: '73269090', isActive: true },
    { categoryId: 'ST-00000021', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Construction Equipment', level3ProductType: 'Scaffolding', hsnCode: '73089090', isActive: true },
    { categoryId: 'ST-00000022', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Construction Equipment', level3ProductType: 'Shuttering Clamp', hsnCode: '73269090', isActive: true },
    { categoryId: 'ST-00000023', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Construction Equipment', level3ProductType: 'Wheel Barrow', hsnCode: '87168090', isActive: true },
    { categoryId: 'ST-00000024', level1MainCategory: 'Construction & Site Materials', level2SubCategory: 'Agricultural & Masonry Tools', level3ProductType: 'Plumb', hsnCode: '90179090', isActive: true },
    { categoryId: 'US-00000001', level1MainCategory: 'Urinal & Sanitation Chemicals', level2SubCategory: 'Urinal Cleaning Blocks', level3ProductType: 'Urinal Screen / Cube', hsnCode: '34029090', isActive: true },
    { categoryId: 'US-00000002', level1MainCategory: 'Urinal & Sanitation Chemicals', level2SubCategory: 'Naphthalene Products', level3ProductType: 'Naphthalene Balls', hsnCode: '29023000', isActive: true },
    { categoryId: 'US-00000003', level1MainCategory: 'Urinal & Sanitation Chemicals', level2SubCategory: 'Industrial Chemicals', level3ProductType: 'Caustic Soda', hsnCode: '28151200', isActive: true },
    { categoryId: 'US-00000004', level1MainCategory: 'Urinal & Sanitation Chemicals', level2SubCategory: 'Industrial Chemicals', level3ProductType: 'Bleaching Powder', hsnCode: '28281000', isActive: true },
  ]);

  console.log(`📂 Categories: ${categories.length}`);

  // Helper to find category _id by categoryId
  const catId = (code) => categories.find(c => c.categoryId === code)._id;

  // ══════════════════════════════════════════════════════════════════════════
  // PRODUCTS (50) — batch 1 of 5 (products 1–10)
  // ══════════════════════════════════════════════════════════════════════════

  const products = await Product.create([
    { sku: 'PRD00000001', name: 'Binary Set - Gift Set 1', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 899, mrp: 1099, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000002', name: 'Fly Set - Gift Set 2', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 899, mrp: 1099, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000003', name: 'Century Set - Gift Set 3', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 949, mrp: 1149, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000004', name: 'Classic Blue - Gift Set 4', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 949, mrp: 1149, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000005', name: 'Set 5 - Steel Bottle Gift Set', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 999, mrp: 1199, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000006', name: 'Zen Set - Gift Set 6', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 999, mrp: 1199, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000007', name: 'Set Cosmos - Gift Set 7', categoryId: catId('GS-00000001'), brand: 'Bot-All', pricing: { basePrice: 1099, mrp: 1349, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000008', name: 'Set Mobot - Gift Set 8', categoryId: catId('GS-00000001'), brand: 'Dialogue', pricing: { basePrice: 1199, mrp: 1449, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000009', name: 'Ceramic Set - Gift Set 9', categoryId: catId('GS-00000002'), brand: 'Dialogue', pricing: { basePrice: 1099, mrp: 1349, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000010', name: '5 Pcs Set - Gift Set 10', categoryId: catId('GS-00000003'), brand: 'Dialogue', pricing: { basePrice: 1499, mrp: 1799, gstRate: 12, hsnCode: '49019900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000011', name: 'Taski R1 - Bathroom Cleaner', categoryId: catId('CH-00000001'), brand: 'Taski (Diversey)', pricing: { basePrice: 1120, mrp: 1400, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000012', name: 'Taski R2 - Hard Surface Cleaner & Teapol', categoryId: catId('CH-00000002'), brand: 'Taski (Diversey)', pricing: { basePrice: 1081, mrp: 1351, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000013', name: 'Taski R3 - Glass Cleaner', categoryId: catId('CH-00000003'), brand: 'Taski (Diversey)', pricing: { basePrice: 1297, mrp: 1621, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000014', name: 'Taski R4 - Furniture Maintainer', categoryId: catId('CH-00000004'), brand: 'Taski (Diversey)', pricing: { basePrice: 1964, mrp: 2455, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000015', name: 'Taski R5 - Liquid Air Freshener', categoryId: catId('CH-00000005'), brand: 'Taski (Diversey)', pricing: { basePrice: 956, mrp: 1195, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000016', name: 'Taski R6 - Toilet Bowl Cleaner', categoryId: catId('CH-00000006'), brand: 'Taski (Diversey)', pricing: { basePrice: 665, mrp: 831, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000017', name: 'Taski R7 - Floor Cleaner', categoryId: catId('CH-00000007'), brand: 'Taski (Diversey)', pricing: { basePrice: 575, mrp: 719, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000018', name: 'Taski D7 - Steel Polish', categoryId: catId('CH-00000008'), brand: 'Taski (Diversey)', pricing: { basePrice: 1740, mrp: 2175, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000019', name: 'Taski R9 - Bathroom Hard Water Cleaner', categoryId: catId('CH-00000009'), brand: 'Taski (Diversey)', pricing: { basePrice: 956, mrp: 1195, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000020', name: 'Taski TR 101', categoryId: catId('CH-00000010'), brand: 'Taski (Diversey)', pricing: { basePrice: 1285, mrp: 1606, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000021', name: 'Taski TR 103', categoryId: catId('CH-00000011'), brand: 'Taski (Diversey)', pricing: { basePrice: 1408, mrp: 1760, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000022', name: 'Sumo D-7', categoryId: catId('CH-00000012'), brand: 'Sumo', pricing: { basePrice: 1740, mrp: 2175, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'liter', packSize: 1, packLabel: '1 LTR', packUom: 'LTR', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000023', name: 'Toilet Roll', categoryId: catId('RT-00000001'), brand: 'Generic', pricing: { basePrice: 130, mrp: 162, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 10, packLabel: '10 pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000024', name: 'Toilet Roll Daffodil', categoryId: catId('RT-00000001'), brand: 'Daffodil', pricing: { basePrice: 24, mrp: 30, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'roll', packSize: 1, packLabel: '1 ROL', packUom: 'ROL', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000025', name: 'Vergin 100 Pulls', categoryId: catId('RT-00000002'), brand: 'Vergin', pricing: { basePrice: 24, mrp: 30, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 20, packLabel: '20 Pkts in 1 Box', packUom: 'Pkt', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000026', name: 'Napkin paper', categoryId: catId('RT-00000003'), brand: 'Generic', pricing: { basePrice: 18, mrp: 22, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 PAC', packUom: 'PAC', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000027', name: 'Tissue Paper Daffodil', categoryId: catId('RT-00000003'), brand: 'Daffodil', pricing: { basePrice: 32, mrp: 40, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 PAC', packUom: 'PAC', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000028', name: 'Wintex Tissue Box 70 Pulls', categoryId: catId('RT-00000004'), brand: 'Wintex', pricing: { basePrice: 22, mrp: 28, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 50, packLabel: '50 Pkts in 1 Box', packUom: 'Pkt', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000029', name: 'Wintex Tissue Box 100 Pulls', categoryId: catId('RT-00000004'), brand: 'Wintex', pricing: { basePrice: 34, mrp: 42, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 50, packLabel: '50 Pkts in 1 Box', packUom: 'Pkt', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000030', name: 'Pasio TissueBox 100 Pulls', categoryId: catId('RT-00000004'), brand: 'Pasio', pricing: { basePrice: 38, mrp: 48, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 64, packLabel: '64 Pkts in 1 Box', packUom: 'Pkt', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000031', name: 'C FOLD', categoryId: catId('RT-00000004'), brand: 'Generic', pricing: { basePrice: 680, mrp: 850, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'paper pack of 20', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000032', name: 'M Fold Dispencer', categoryId: catId('RT-00000004'), brand: 'Generic', pricing: { basePrice: 430, mrp: 538, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000033', name: 'M FOLD', categoryId: catId('RT-00000004'), brand: 'Generic', pricing: { basePrice: 24, mrp: 30, gstRate: 12, hsnCode: '48181090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 PAC', packUom: 'PAC', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000034', name: 'Harpic 500ml', categoryId: catId('CH-00000013'), brand: 'Harpic', pricing: { basePrice: 188, mrp: 110, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000035', name: 'Harpic 1000ml', categoryId: catId('CH-00000013'), brand: 'Harpic', pricing: { basePrice: 177, mrp: 178, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 1000, packLabel: '1000ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000036', name: 'Red Harpic 500ml', categoryId: catId('CH-00000014'), brand: 'Harpic', pricing: { basePrice: 88, mrp: 91, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000037', name: 'Red Harpic 1 Ltr', categoryId: catId('CH-00000014'), brand: 'Harpic', pricing: { basePrice: 175, mrp: 199, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000038', name: 'Colin 500ml', categoryId: catId('CH-00000015'), brand: 'Colin', pricing: { basePrice: 91, mrp: 140, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000039', name: 'Lizol 500ml', categoryId: catId('CH-00000016'), brand: 'Lizol', pricing: { basePrice: 98, mrp: 123, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000040', name: 'Lizol 1000ml', categoryId: catId('CH-00000016'), brand: 'Lizol', pricing: { basePrice: 180, mrp: 220, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 1000, packLabel: '1000ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000041', name: 'Lizol 2 Ltr', categoryId: catId('CH-00000016'), brand: 'Lizol', pricing: { basePrice: 366, mrp: 440, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 2, packLabel: '2 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000042', name: 'Lizol 5 Ltr', categoryId: catId('CH-00000016'), brand: 'Lizol', pricing: { basePrice: 718, mrp: 899, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000043', name: 'Odonil 50gm Cube', categoryId: catId('CH-00000018'), brand: 'Odonil', pricing: { basePrice: 30, mrp: 38, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 50, packLabel: '50 gm Cube', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000044', name: 'Odonil Room Freshener Spray', categoryId: catId('CH-00000019'), brand: 'Odonil', pricing: { basePrice: 70, mrp: 88, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000045', name: 'Odonil Zipper', categoryId: catId('CH-00000020'), brand: 'Odonil', pricing: { basePrice: 38, mrp: 48, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000046', name: 'Godrej Air Pocket', categoryId: catId('CH-00000021'), brand: 'Godrej', pricing: { basePrice: 47, mrp: 59, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000047', name: 'Godrej Room Freshener', categoryId: catId('CH-00000021'), brand: 'Godrej', pricing: { basePrice: 85, mrp: 106, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000048', name: 'Godrej Air Matic Combo', categoryId: catId('CH-00000021'), brand: 'Godrej', pricing: { basePrice: 382, mrp: 478, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000049', name: 'Godrej Air Matic Refill', categoryId: catId('CH-00000021'), brand: 'Godrej', pricing: { basePrice: 173, mrp: 216, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000050', name: 'Godrej Good Night Combo', categoryId: catId('CH-00000021'), brand: 'Godrej', pricing: { basePrice: 80, mrp: 100, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000051', name: 'Godrej Good Night Refill', categoryId: catId('CH-00000021'), brand: 'Godrej', pricing: { basePrice: 126, mrp: 158, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 2Pcs', packUom: '2Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000052', name: 'Air Wick Room Spray', categoryId: catId('CH-00000019'), brand: 'Air Wick', pricing: { basePrice: 140, mrp: 175, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000053', name: 'Air Wick Combo', categoryId: catId('CH-00000019'), brand: 'Air Wick', pricing: { basePrice: 456, mrp: 570, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'Set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000054', name: 'Air Wick Refill', categoryId: catId('CH-00000019'), brand: 'Air Wick', pricing: { basePrice: 252, mrp: 315, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000055', name: 'All Out Combo', categoryId: catId('CH-00000022'), brand: 'All Out', pricing: { basePrice: 80, mrp: 100, gstRate: 18, hsnCode: '38089191' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'Set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000056', name: 'All Out Refill', categoryId: catId('CH-00000022'), brand: 'All Out', pricing: { basePrice: 64, mrp: 80, gstRate: 18, hsnCode: '38089191' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000057', name: 'Black Hit 400ml', categoryId: catId('CH-00000022'), brand: 'HIT', pricing: { basePrice: 139, mrp: 174, gstRate: 18, hsnCode: '38089191' }, inventory: { unit: 'piece', packSize: 400, packLabel: '400ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000058', name: 'Red Hit 400ml', categoryId: catId('CH-00000022'), brand: 'HIT', pricing: { basePrice: 139, mrp: 174, gstRate: 18, hsnCode: '38089191' }, inventory: { unit: 'piece', packSize: 400, packLabel: '400ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000059', name: 'Black Hit 200ml', categoryId: catId('CH-00000022'), brand: 'HIT', pricing: { basePrice: 89, mrp: 111, gstRate: 18, hsnCode: '38089191' }, inventory: { unit: 'piece', packSize: 200, packLabel: '200ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000060', name: 'Red Hit 200ml', categoryId: catId('CH-00000022'), brand: 'HIT', pricing: { basePrice: 89, mrp: 111, gstRate: 18, hsnCode: '38089191' }, inventory: { unit: 'piece', packSize: 200, packLabel: '200ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000061', name: 'Pril 425ml', categoryId: catId('CH-00000023'), brand: 'Pril', pricing: { basePrice: 93, mrp: 116, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 425, packLabel: '425ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000062', name: 'Pril 2 Ltr', categoryId: catId('CH-00000023'), brand: 'Pril', pricing: { basePrice: 330, mrp: 412, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 2, packLabel: '2 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000063', name: 'Vim Liquid 500ml', categoryId: catId('CH-00000023'), brand: 'Vim', pricing: { basePrice: 103, mrp: 129, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000064', name: 'Vim Liquid 750ml', categoryId: catId('CH-00000023'), brand: 'Vim', pricing: { basePrice: 150, mrp: 188, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 750, packLabel: '750ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000065', name: 'Vim Liquid 5 Ltr', categoryId: catId('CH-00000023'), brand: 'Vim', pricing: { basePrice: 630, mrp: 788, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000066', name: 'Dettol Pump 200ml', categoryId: catId('HP-00000001'), brand: 'Dettol', pricing: { basePrice: 60, mrp: 65, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'piece', packSize: 200, packLabel: '200ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000067', name: 'Dettol 900ml', categoryId: catId('HP-00000001'), brand: 'Dettol', pricing: { basePrice: 118, mrp: 179, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'piece', packSize: 900, packLabel: '900ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000068', name: 'Dettol 675ml', categoryId: catId('HP-00000001'), brand: 'Dettol', pricing: { basePrice: 83, mrp: 104, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'piece', packSize: 675, packLabel: '675ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000069', name: 'Dettol 5 Ltr', categoryId: catId('HP-00000001'), brand: 'Dettol', pricing: { basePrice: 570, mrp: 712, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000070', name: 'Life Bouy 5 Ltr', categoryId: catId('HP-00000001'), brand: 'Lifebuoy', pricing: { basePrice: 460, mrp: 575, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000071', name: 'Fem Handwash 5 Ltr', categoryId: catId('HP-00000001'), brand: 'Fem', pricing: { basePrice: 480, mrp: 600, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000072', name: 'Sachee Hand Wash 5 Ltr', categoryId: catId('HP-00000001'), brand: 'Sachee', pricing: { basePrice: 260, mrp: 325, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr Pink', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000073', name: 'Generic Hand Wash 5 Ltr', categoryId: catId('HP-00000001'), brand: 'Generic', pricing: { basePrice: 200, mrp: 250, gstRate: 18, hsnCode: '34013000' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr Pink', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000074', name: 'Generic White Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'HIT', pricing: { basePrice: 60, mrp: 75, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000075', name: 'Sachee White Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'HIT', pricing: { basePrice: 90, mrp: 112, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000076', name: 'Generic Black Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'Generic', pricing: { basePrice: 180, mrp: 225, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000077', name: 'Cleanjo White Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'HIT', pricing: { basePrice: 150, mrp: 188, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000078', name: 'Trisul White Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'HIT', pricing: { basePrice: 145, mrp: 181, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000079', name: 'Trisul Black Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'Trisul', pricing: { basePrice: 290, mrp: 362, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000080', name: 'Gainda White Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'HIT', pricing: { basePrice: 145, mrp: 181, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000081', name: 'Gainda Black Phenyl 5 Ltr', categoryId: catId('HP-00000002'), brand: 'Gainda', pricing: { basePrice: 285, mrp: 356, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000082', name: 'Teepol Generic 5 Ltr', categoryId: catId('HP-00000002'), brand: 'Generic', pricing: { basePrice: 220, mrp: 275, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000083', name: 'Hypo Generic 5 Ltr', categoryId: catId('HP-00000002'), brand: 'Generic', pricing: { basePrice: 180, mrp: 225, gstRate: 18, hsnCode: '38089400' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000084', name: 'Toilet Cleaner (Harpic) Generic 5 Ltr', categoryId: catId('CH-00000017'), brand: 'Harpic', pricing: { basePrice: 160, mrp: 200, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000085', name: 'Glass Cleaner (Colin) Generic 5 Ltr', categoryId: catId('CH-00000017'), brand: 'Colin', pricing: { basePrice: 140, mrp: 175, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000086', name: 'Hydro Chloric Acid 5 Ltr', categoryId: catId('HP-00000003'), brand: 'Generic', pricing: { basePrice: 60, mrp: 75, gstRate: 18, hsnCode: '28061000' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000087', name: 'Fena Washing Powder 500gm', categoryId: catId('HP-00000004'), brand: 'Fena', pricing: { basePrice: 32, mrp: 40, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'pack', packSize: 500, packLabel: '500 gm', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000088', name: 'Fena Washing Powder 1kg', categoryId: catId('HP-00000004'), brand: 'Fena', pricing: { basePrice: 62.5, mrp: 78, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 kg', packUom: 'Kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000089', name: 'Nirma Washing Powder 500gm', categoryId: catId('HP-00000004'), brand: 'Nirma', pricing: { basePrice: 31.5, mrp: 39, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'pack', packSize: 500, packLabel: '500 gm', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000090', name: 'Nirma Washing Powder 1kg', categoryId: catId('HP-00000004'), brand: 'Nirma', pricing: { basePrice: 51, mrp: 64, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 kg', packUom: 'Kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000091', name: 'Surf Excel Easy Wash 1kg', categoryId: catId('HP-00000004'), brand: 'Surf Excel', pricing: { basePrice: 106, mrp: 132, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 kg', packUom: 'Kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000092', name: 'Fena Soap 10 MRP', categoryId: catId('HP-00000005'), brand: 'Fena', pricing: { basePrice: 7.8, mrp: 10, gstRate: 18, hsnCode: '34011190' }, inventory: { unit: 'piece', packSize: 1, packLabel: '10 MRP', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000093', name: 'Fena Soap 5 MRP', categoryId: catId('HP-00000005'), brand: 'Fena', pricing: { basePrice: 3.9, mrp: 5, gstRate: 18, hsnCode: '34011190' }, inventory: { unit: 'piece', packSize: 1, packLabel: '5 MRP', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000094', name: 'Lifebouy Soap', categoryId: catId('HP-00000005'), brand: 'Lifebuoy', pricing: { basePrice: 8.7, mrp: 10, gstRate: 18, hsnCode: '34011190' }, inventory: { unit: 'piece', packSize: 1, packLabel: '10 MRP', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000095', name: 'Dettol Soap', categoryId: catId('HP-00000005'), brand: 'Dettol', pricing: { basePrice: 8.7, mrp: 10, gstRate: 18, hsnCode: '34011190' }, inventory: { unit: 'piece', packSize: 1, packLabel: '10 MRP', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000096', name: 'Generic Urinal Screen', categoryId: catId('US-00000001'), brand: 'Generic', pricing: { basePrice: 25, mrp: 50, gstRate: 18, hsnCode: '34029090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000097', name: 'V Screen', categoryId: catId('US-00000001'), brand: 'Generic', pricing: { basePrice: 95, mrp: 180, gstRate: 18, hsnCode: '34029090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000098', name: 'Sanifresh A1 Urinal Cubes', categoryId: catId('US-00000001'), brand: 'Sanifresh', pricing: { basePrice: 85, mrp: 180, gstRate: 18, hsnCode: '34029090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 Pkt', packUom: 'Pkt', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000099', name: 'Naphthalene Balls 100gm', categoryId: catId('US-00000002'), brand: 'Generic', pricing: { basePrice: 23, mrp: 45, gstRate: 18, hsnCode: '29023000' }, inventory: { unit: 'pack', packSize: 100, packLabel: '100 gm (Trisul)', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000100', name: 'Naphthalene Balls 1kg', categoryId: catId('US-00000002'), brand: 'Generic', pricing: { basePrice: 200, mrp: 200, gstRate: 18, hsnCode: '29023000' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 kg', packUom: 'Kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000101', name: 'Kiwi Drainex', categoryId: catId('US-00000001'), brand: 'Kiwi', pricing: { basePrice: 23, mrp: 30, gstRate: 18, hsnCode: '34029090' }, inventory: { unit: 'pack', packSize: 1, packLabel: '1 Pkt', packUom: 'Pkt', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000102', name: 'Caustic Soda', categoryId: catId('US-00000003'), brand: 'Generic', pricing: { basePrice: 80, mrp: 90, gstRate: 18, hsnCode: '28151200' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000103', name: 'Bleaching Powder', categoryId: catId('US-00000004'), brand: 'Generic', pricing: { basePrice: 35, mrp: 100, gstRate: 18, hsnCode: '28281000' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000104', name: 'Soft Broom Steel Pipe 300gm', categoryId: catId('HE-00000001'), brand: 'Generic', pricing: { basePrice: 55, mrp: 80, gstRate: 5, hsnCode: '96031000' }, inventory: { unit: 'piece', packSize: 300, packLabel: '300 gm', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000105', name: 'Soft Broom Plastic 350gm', categoryId: catId('HE-00000001'), brand: 'Generic', pricing: { basePrice: 48, mrp: 90, gstRate: 5, hsnCode: '96031000' }, inventory: { unit: 'piece', packSize: 350, packLabel: '350 gm', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000106', name: 'Hard Broom 300gm', categoryId: catId('HE-00000001'), brand: 'Generic', pricing: { basePrice: 30, mrp: 45, gstRate: 5, hsnCode: '96031000' }, inventory: { unit: 'piece', packSize: 300, packLabel: '300gm', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000107', name: 'Hard Broom 350gm', categoryId: catId('HE-00000001'), brand: 'Generic', pricing: { basePrice: 32, mrp: 55, gstRate: 5, hsnCode: '96031000' }, inventory: { unit: 'piece', packSize: 350, packLabel: '350 gm', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000108', name: 'Hard Broom 400gm Long', categoryId: catId('HE-00000001'), brand: 'Generic', pricing: { basePrice: 40, mrp: 60, gstRate: 5, hsnCode: '96031000' }, inventory: { unit: 'piece', packSize: 400, packLabel: '400gm Long', packUom: 'Gm', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000109', name: 'Lathi', categoryId: catId('HE-00000001'), brand: 'Generic', pricing: { basePrice: 60, mrp: 130, gstRate: 5, hsnCode: '96031000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000110', name: 'Wiper 21inch', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 85, mrp: 140, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '21inch', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000111', name: 'Wiper 18inch', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 80, mrp: 130, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '18inch', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000112', name: 'Wiper National 24inch', categoryId: catId('HE-00000002'), brand: 'National', pricing: { basePrice: 360, mrp: 480, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '24inch', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000113', name: 'Kitchen Wiper', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 1717, mrp: 35, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000114', name: 'Toilet Brush Normal', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 24, mrp: 45, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Normal', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000115', name: 'Toilet Brush Medium', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 55, mrp: 60, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Medium', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000116', name: 'Toilet Brush Maha Laxmi Heavy', categoryId: catId('HE-00000002'), brand: 'Maha Laxmi', pricing: { basePrice: 75, mrp: 110, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Heavy', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000117', name: 'Jala Brush', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 80, mrp: 110, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000118', name: 'Feather Brush Small', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 35, mrp: 60, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Small', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000119', name: 'Feather Brush Big', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 16, mrp: 70, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Big', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000120', name: 'Carpet Brush Plastic', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 55, mrp: 80, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Plastic', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000121', name: 'Carpet Brush Wooden', categoryId: catId('HE-00000002'), brand: 'Generic', pricing: { basePrice: 40, mrp: 90, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Wooden', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000122', name: 'Dust Control Normal', categoryId: catId('HE-00000003'), brand: 'Generic', pricing: { basePrice: 120, mrp: 200, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Normal', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000123', name: 'Dust Control Medium', categoryId: catId('HE-00000003'), brand: 'Generic', pricing: { basePrice: 140, mrp: 250, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Medium', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000124', name: 'Dust Control Heavy', categoryId: catId('HE-00000003'), brand: 'Generic', pricing: { basePrice: 240, mrp: 300, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: 'Heavy', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000125', name: 'Spray Bottle 500ml', categoryId: catId('HE-00000003'), brand: 'Generic', pricing: { basePrice: 35, mrp: 50, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000126', name: 'Spray Bottle 750ml', categoryId: catId('HE-00000003'), brand: 'Generic', pricing: { basePrice: 35, mrp: 60, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 750, packLabel: '750ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000127', name: 'Scotch Brite', categoryId: catId('HE-00000004'), brand: '3M Scotch-Brite', pricing: { basePrice: 70, mrp: 26, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000128', name: 'Steel Juna', categoryId: catId('HE-00000004'), brand: 'Generic', pricing: { basePrice: 8, mrp: 10, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000129', name: 'Plastic Juna', categoryId: catId('HE-00000004'), brand: 'Generic', pricing: { basePrice: 7, mrp: 10, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000130', name: 'Buffing Pad Nortan 17inch', categoryId: catId('HE-00000004'), brand: 'Norton', pricing: { basePrice: 340, mrp: 380, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '17inch', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000131', name: 'Buffing Pad 3M 17inch', categoryId: catId('HE-00000004'), brand: 'Generic', pricing: { basePrice: 360, mrp: 480, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '3M 17inch', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000132', name: 'Safety Mask', categoryId: catId('SF-00000021'), brand: 'Generic', pricing: { basePrice: 110, mrp: 138, gstRate: 18, hsnCode: '63079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000133', name: 'Scraper Glass', categoryId: catId('HN-00000025'), brand: 'Generic', pricing: { basePrice: 70, mrp: 88, gstRate: 18, hsnCode: '82054000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000134', name: 'Soap Dispenser', categoryId: catId('HE-00000005'), brand: 'Generic', pricing: { basePrice: 210, mrp: 262, gstRate: 18, hsnCode: '39249090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000135', name: 'Sponge', categoryId: catId('HE-00000004'), brand: 'Generic', pricing: { basePrice: 10, mrp: 12, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000136', name: 'Thinner', categoryId: catId('CH-00000024'), brand: 'Generic', pricing: { basePrice: 140, mrp: 175, gstRate: 18, hsnCode: '38140090' }, inventory: { unit: 'liter', packSize: 1, packLabel: '1 LTR', packUom: 'LTR', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000137', name: 'Toilet Cleaner HCL 600ml', categoryId: catId('CH-00000017'), brand: 'Generic', pricing: { basePrice: 20, mrp: 25, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 600, packLabel: '600ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000138', name: 'Window Foam', categoryId: catId('CH-00000017'), brand: 'Generic', pricing: { basePrice: 130, mrp: 162, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000139', name: 'Toilet Cleaner 5 Ltr', categoryId: catId('CH-00000017'), brand: 'Generic', pricing: { basePrice: 170, mrp: 212, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 5, packLabel: '5 Ltr Can', packUom: 'Ltr', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000140', name: 'Battery AA', categoryId: catId('EP-00000013'), brand: 'Generic', pricing: { basePrice: 17, mrp: 21, gstRate: 18, hsnCode: '85065000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000141', name: 'Hand Towel', categoryId: catId('RT-00000005'), brand: 'Generic', pricing: { basePrice: 50, mrp: 62, gstRate: 18, hsnCode: '63026000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '14*24', packUom: 'PCS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000142', name: 'Disposable Pantry Cap', categoryId: catId('HE-00000007'), brand: 'Generic', pricing: { basePrice: 70, mrp: 88, gstRate: 18, hsnCode: '63079090' }, inventory: { unit: 'pack', packSize: 100, packLabel: '100Pcs', packUom: 'Pcs', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000143', name: 'Dust Bin S.S', categoryId: catId('HE-00000006'), brand: 'Generic', pricing: { basePrice: 220, mrp: 275, gstRate: 18, hsnCode: '73239390' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000144', name: 'Lyzol 500ml', categoryId: catId('CH-00000017'), brand: 'Lizol', pricing: { basePrice: 94, mrp: 118, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'piece', packSize: 500, packLabel: '500 ml', packUom: 'ml', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000145', name: 'Hard Surface Cleaner 1 Can', categoryId: catId('CH-00000017'), brand: 'Generic', pricing: { basePrice: 445, mrp: 556, gstRate: 18, hsnCode: '34022090' }, inventory: { unit: 'can', packSize: 1, packLabel: '1 CAN', packUom: 'CAN', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000146', name: 'Air Freshener Refill Airwick', categoryId: catId('CH-00000019'), brand: 'Air Wick', pricing: { basePrice: 248, mrp: 310, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000147', name: 'Room Freshener Generic', categoryId: catId('CH-00000019'), brand: 'Generic', pricing: { basePrice: 75, mrp: 94, gstRate: 18, hsnCode: '33074900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000148', name: 'Scotch Bright', categoryId: catId('HE-00000004'), brand: '3M Scotch-Brite', pricing: { basePrice: 70, mrp: 88, gstRate: 18, hsnCode: '68053000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 NOS', packUom: 'NOS', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000149', name: 'Eropia Gas Regulator Single Meter Single Stage Lite', categoryId: catId('GW-00000001'), brand: 'Eropia', pricing: { basePrice: 850, mrp: 1050, gstRate: 18, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000150', name: 'Eropia Gas Regulator Double Meter Single Stage Lite', categoryId: catId('GW-00000002'), brand: 'Eropia', pricing: { basePrice: 1050, mrp: 1299, gstRate: 18, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000151', name: 'Eropia Gas Regulator Single Meter Single Stage Medium', categoryId: catId('GW-00000001'), brand: 'Eropia', pricing: { basePrice: 1150, mrp: 1399, gstRate: 18, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000152', name: 'Eropia Gas Regulator Double Meter Single Stage Medium', categoryId: catId('GW-00000002'), brand: 'Eropia', pricing: { basePrice: 1350, mrp: 1649, gstRate: 18, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000153', name: 'Eropia Gas Regulator Single Meter Single Stage Heavy', categoryId: catId('GW-00000001'), brand: 'Eropia', pricing: { basePrice: 1450, mrp: 1799, gstRate: 18, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000154', name: 'Eropia Gas Regulator Double Meter Single Stage Heavy', categoryId: catId('GW-00000002'), brand: 'Eropia', pricing: { basePrice: 1750, mrp: 2149, gstRate: 18, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000155', name: 'Eropia Back Fire Arrestor', categoryId: catId('GW-00000005'), brand: 'Eropia', pricing: { basePrice: 350, mrp: 450, gstRate: 18, hsnCode: '84819090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000156', name: 'Eropia Gas Cutting Nozzle', categoryId: catId('GW-00000004'), brand: 'Eropia', pricing: { basePrice: 280, mrp: 360, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000157', name: 'Eropia Gas Cutting Torch Heavy Duty', categoryId: catId('GW-00000003'), brand: 'Eropia', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000158', name: 'Eropia Welding Holder KD-00001000', categoryId: catId('KW-00000005'), brand: 'Eropia', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '85159000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000159', name: 'Eropia Gas Hose Pipe', categoryId: catId('GW-00000006'), brand: 'Eropia', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '39173990' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000160', name: 'Eropia Welding Cable', categoryId: catId('KW-00000007'), brand: 'Eropia', pricing: { basePrice: 95, mrp: 120, gstRate: 18, hsnCode: '85444990' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000161', name: 'Messer Gas Cutting Torch', categoryId: catId('GW-00000003'), brand: 'Messer', pricing: { basePrice: 3500, mrp: 4299, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000162', name: 'Anme and Pnme Gas Cutting Nozzle', categoryId: catId('GW-00000004'), brand: 'Generic', pricing: { basePrice: 250, mrp: 320, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000163', name: 'Argon Torch', categoryId: catId('GW-00000013'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '85151900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000164', name: 'Armature', categoryId: catId('KW-00000013'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '85030090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000165', name: 'Cable Connector', categoryId: catId('GW-00000020'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '85369090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000166', name: 'Ceramic Nozzle', categoryId: catId('GW-00000015'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '69091900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000167', name: 'Checkmate Spray', categoryId: catId('KW-00000016'), brand: 'Checkmate', pricing: { basePrice: 320, mrp: 399, gstRate: 18, hsnCode: '38089190' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000168', name: 'CO2 Regulator With Flow Meter', categoryId: catId('GW-00000011'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '90262000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000169', name: 'CO2 Regulator With Preheater', categoryId: catId('GW-00000011'), brand: 'Generic', pricing: { basePrice: 2200, mrp: 2699, gstRate: 18, hsnCode: '90262000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000170', name: 'Conical Nozzle', categoryId: catId('GW-00000016'), brand: 'Generic', pricing: { basePrice: 150, mrp: 189, gstRate: 18, hsnCode: '69091900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000171', name: 'Ador Mig Welding Machine', categoryId: catId('GW-00000017'), brand: 'Ador', pricing: { basePrice: 28000, mrp: 34999, gstRate: 18, hsnCode: '85152900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000172', name: 'Field Coil', categoryId: catId('KW-00000014'), brand: 'Generic', pricing: { basePrice: 950, mrp: 1199, gstRate: 18, hsnCode: '85030090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000173', name: 'Gas Welding Lighter', categoryId: catId('GW-00000008'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '36050000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000174', name: 'Gas Cylinder Key Hero', categoryId: catId('GW-00000009'), brand: 'Hero', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '82055900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000175', name: 'Hose Clamp', categoryId: catId('GW-00000007'), brand: 'Generic', pricing: { basePrice: 35, mrp: 49, gstRate: 18, hsnCode: '73079990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000176', name: 'Liner', categoryId: catId('GW-00000021'), brand: 'Generic', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '85159000' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000177', name: 'LPG Adapter', categoryId: catId('GW-00000010'), brand: 'Generic', pricing: { basePrice: 220, mrp: 279, gstRate: 18, hsnCode: '84818090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000178', name: 'Mig Welding Machine Generic', categoryId: catId('GW-00000017'), brand: 'Generic', pricing: { basePrice: 22000, mrp: 27499, gstRate: 18, hsnCode: '85152900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000179', name: 'Mig Wire', categoryId: catId('GW-00000019'), brand: 'Generic', pricing: { basePrice: 350, mrp: 429, gstRate: 18, hsnCode: '72299090' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000180', name: 'Mig Torch 36 KD', categoryId: catId('GW-00000018'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '85159000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000181', name: 'Needle Vibrator', categoryId: catId('KW-00000015'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 18, hsnCode: '84798990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000182', name: 'Pianowire', categoryId: catId('KW-00000010'), brand: 'Generic', pricing: { basePrice: 280, mrp: 349, gstRate: 18, hsnCode: '72179090' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000183', name: 'Plasma Welding Machine', categoryId: catId('KW-00000002'), brand: 'Generic', pricing: { basePrice: 35000, mrp: 43499, gstRate: 18, hsnCode: '85152900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000184', name: 'Portable Electrode Oven 5 Kg', categoryId: catId('KW-00000004'), brand: 'Generic', pricing: { basePrice: 4500, mrp: 5499, gstRate: 18, hsnCode: '85169000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000185', name: 'Pressure Gauge H Guru', categoryId: catId('GW-00000012'), brand: 'H Guru', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '90262000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000186', name: 'Pug Machine', categoryId: catId('KW-00000003'), brand: 'Generic', pricing: { basePrice: 18000, mrp: 22499, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000187', name: 'S.S Filler Wire', categoryId: catId('KW-00000009'), brand: 'Generic', pricing: { basePrice: 480, mrp: 599, gstRate: 18, hsnCode: '72229090' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000188', name: 'Tungsten Electrode', categoryId: catId('GW-00000014'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '85159000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000189', name: 'Welding Black Glass', categoryId: catId('KW-00000012'), brand: 'Generic', pricing: { basePrice: 45, mrp: 59, gstRate: 18, hsnCode: '70071900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000190', name: 'Welding Clear Glass', categoryId: catId('KW-00000012'), brand: 'Generic', pricing: { basePrice: 25, mrp: 35, gstRate: 18, hsnCode: '70071900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000191', name: 'Welding Electrode', categoryId: catId('KW-00000008'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '83111000' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000192', name: 'Welding Head Screen', categoryId: catId('KW-00000011'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '90049090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000193', name: 'Welding Machine 400amp', categoryId: catId('KW-00000001'), brand: 'Generic', pricing: { basePrice: 18000, mrp: 22499, gstRate: 18, hsnCode: '85152900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000194', name: 'Welding Machine Arc 255 Single Double Phase', categoryId: catId('KW-00000001'), brand: 'Generic', pricing: { basePrice: 8500, mrp: 10499, gstRate: 18, hsnCode: '85152900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000195', name: 'Welding Machine Earth Clamp', categoryId: catId('KW-00000006'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '85159000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000196', name: 'Yamato Flow Meter', categoryId: catId('GW-00000011'), brand: 'Yamato', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '90262000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000197', name: 'Boiler Suit (Dangri)', categoryId: catId('SF-00000001'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 5, hsnCode: '62113990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000198', name: 'Caution Tape', categoryId: catId('SF-00000017'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '39239090' }, inventory: { unit: 'roll', packSize: 1, packLabel: '1 Roll', packUom: 'roll', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000199', name: 'Cylinder Safety Guard', categoryId: catId('SF-00000020'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '73269090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000200', name: 'Fire Cylinder', categoryId: catId('SF-00000015'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2249, gstRate: 18, hsnCode: '84243000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000201', name: 'Fire Blanket', categoryId: catId('SF-00000016'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 18, hsnCode: '70199090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000202', name: 'Gum Boot', categoryId: catId('SF-00000013'), brand: 'Generic', pricing: { basePrice: 450, mrp: 559, gstRate: 18, hsnCode: '64011010' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000203', name: 'Hand Gloves Dotted', categoryId: catId('SF-00000008'), brand: 'Generic', pricing: { basePrice: 45, mrp: 59, gstRate: 18, hsnCode: '39261090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000204', name: 'Hand Gloves PVC Coated', categoryId: catId('SF-00000009'), brand: 'Generic', pricing: { basePrice: 65, mrp: 79, gstRate: 18, hsnCode: '39261090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000205', name: 'Hilson Beston Safety Shoes', categoryId: catId('SF-00000012'), brand: 'Hillson', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '64011090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000206', name: 'Honeywell Full Face Mask', categoryId: catId('SF-00000006'), brand: 'Honeywell', pricing: { basePrice: 3500, mrp: 4299, gstRate: 18, hsnCode: '90049090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000207', name: 'Leather Hand Sleeves', categoryId: catId('SF-00000010'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '39261090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000208', name: 'Leather Shoulder Pad', categoryId: catId('SF-00000011'), brand: 'Generic', pricing: { basePrice: 220, mrp: 279, gstRate: 18, hsnCode: '39261090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000209', name: 'Leather Hand Gloves Red', categoryId: catId('SF-00000007'), brand: 'Generic', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '39261090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000210', name: 'Leg Guard Leather', categoryId: catId('SF-00000014'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '39261090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000211', name: 'Safety Belt Full Body Double Rope', categoryId: catId('SF-00000004'), brand: 'Karam', pricing: { basePrice: 2200, mrp: 2699, gstRate: 18, hsnCode: '84831090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000212', name: 'Safety Goggles', categoryId: catId('SF-00000005'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '90049090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000213', name: 'Safety Helmet', categoryId: catId('SF-00000002'), brand: 'Generic', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '65119090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000214', name: 'Safety Jacket', categoryId: catId('SF-00000003'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '62113990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000215', name: 'Safety Shoes Bata', categoryId: catId('SF-00000012'), brand: 'Bata', pricing: { basePrice: 1800, mrp: 2249, gstRate: 18, hsnCode: '64011090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000216', name: 'Safety Shoes For Labour', categoryId: catId('SF-00000012'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '64011090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000217', name: 'Safety Shoes Tiger Lorex', categoryId: catId('SF-00000012'), brand: 'Tiger', pricing: { basePrice: 1400, mrp: 1749, gstRate: 18, hsnCode: '64011090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000218', name: 'Safety Cone', categoryId: catId('SF-00000018'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '39239090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000219', name: 'Safety Net', categoryId: catId('SF-00000019'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '56079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000220', name: 'Zoom Safety Goggles', categoryId: catId('SF-00000005'), brand: 'Zoom', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '90049090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000221', name: 'Adjustable Wrench', categoryId: catId('HN-00000001'), brand: 'Generic', pricing: { basePrice: 280, mrp: 349, gstRate: 18, hsnCode: '82041200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000222', name: 'Air Impact Wrench', categoryId: catId('HN-00000002'), brand: 'Generic', pricing: { basePrice: 3500, mrp: 4299, gstRate: 18, hsnCode: '84672900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000223', name: 'Allen Key Set', categoryId: catId('HN-00000011'), brand: 'Generic', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '82059000' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000224', name: 'Chain Pipe Wrench', categoryId: catId('HN-00000003'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 18, hsnCode: '82041200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000225', name: 'Combination Plier', categoryId: catId('HN-00000008'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '82035000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000226', name: 'Double Open & Ring Spanners', categoryId: catId('HN-00000004'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '82041100' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000227', name: 'Drive Hex Sockets Set', categoryId: catId('HN-00000012'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '82042000' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000228', name: 'Fibre Claw Hammer', categoryId: catId('HN-00000020'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '82051000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000229', name: 'Filler Gauge', categoryId: catId('HN-00000015'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '90319090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000230', name: 'Flat File Bastard', categoryId: catId('HN-00000019'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '82032000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000231', name: 'Grease Gun', categoryId: catId('HN-00000022'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '84241000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000232', name: 'Hexaframe and Hexablade', categoryId: catId('HN-00000023'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '82029900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000233', name: 'Hydraulic Jack', categoryId: catId('HN-00000021'), brand: 'Generic', pricing: { basePrice: 2800, mrp: 3499, gstRate: 18, hsnCode: '84254200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000234', name: 'Nose Plier', categoryId: catId('HN-00000009'), brand: 'Generic', pricing: { basePrice: 150, mrp: 189, gstRate: 18, hsnCode: '82035000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000235', name: 'Number Punch', categoryId: catId('HN-00000018'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '82055100' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000236', name: 'Outside Micrometer', categoryId: catId('HN-00000016'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '90317090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000237', name: 'Pipe Vice', categoryId: catId('HN-00000024'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '82055900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000238', name: 'Reversible Ratchet Handle', categoryId: catId('HN-00000007'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '82042000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000239', name: 'Screw Drivers', categoryId: catId('HN-00000013'), brand: 'Generic', pricing: { basePrice: 80, mrp: 99, gstRate: 18, hsnCode: '82059090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000240', name: 'Screwdriver Set', categoryId: catId('HN-00000014'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '82059090' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000241', name: 'Slogging Spanner', categoryId: catId('HN-00000005'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '82041200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000242', name: 'Torque Wrench', categoryId: catId('HN-00000006'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '82041200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000243', name: 'Try Square', categoryId: catId('HN-00000017'), brand: 'Generic', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '90173090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000244', name: 'Wire Stripper', categoryId: catId('HN-00000010'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '82032000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000245', name: 'Armature (Power Tools)', categoryId: catId('PT-00000017'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '85030090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000246', name: 'Bosch Cutting Wheel', categoryId: catId('PT-00000002'), brand: 'Bosch', pricing: { basePrice: 45, mrp: 59, gstRate: 18, hsnCode: '68042290' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000247', name: 'Bosch Grinder', categoryId: catId('PT-00000001'), brand: 'Bosch', pricing: { basePrice: 3800, mrp: 4699, gstRate: 18, hsnCode: '84672200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000248', name: 'Bosch Grinding Wheel AG7', categoryId: catId('PT-00000003'), brand: 'Bosch', pricing: { basePrice: 85, mrp: 109, gstRate: 18, hsnCode: '68042100' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000249', name: 'Broach Cutter', categoryId: catId('PT-00000008'), brand: 'Generic', pricing: { basePrice: 2800, mrp: 3499, gstRate: 18, hsnCode: '82079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000250', name: 'Buffing Wheel', categoryId: catId('PT-00000004'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '68042290' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000251', name: 'Carbon Brush', categoryId: catId('PT-00000018'), brand: 'Generic', pricing: { basePrice: 80, mrp: 99, gstRate: 18, hsnCode: '85452000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000252', name: 'Chain Saw', categoryId: catId('PT-00000016'), brand: 'Generic', pricing: { basePrice: 8500, mrp: 10499, gstRate: 18, hsnCode: '84672900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000253', name: 'Chisels', categoryId: catId('PT-00000020'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '82059090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000254', name: 'Cup Wire Brush', categoryId: catId('PT-00000005'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000255', name: 'Cutoff Machine', categoryId: catId('PT-00000013'), brand: 'Generic', pricing: { basePrice: 6500, mrp: 7999, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000256', name: 'Demolition Hammer', categoryId: catId('PT-00000023'), brand: 'Generic', pricing: { basePrice: 6500, mrp: 7999, gstRate: 18, hsnCode: '84679900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000257', name: 'Drill Chuck', categoryId: catId('PT-00000011'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '84662090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000258', name: 'Electric Blower', categoryId: catId('PT-00000022'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '84145990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000259', name: 'Field Coil (Power Tools)', categoryId: catId('PT-00000019'), brand: 'Generic', pricing: { basePrice: 950, mrp: 1199, gstRate: 18, hsnCode: '85030090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000260', name: 'Hammer Drill Bits', categoryId: catId('PT-00000010'), brand: 'Generic', pricing: { basePrice: 80, mrp: 99, gstRate: 18, hsnCode: '82079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000261', name: 'Holesaw Cutter', categoryId: catId('PT-00000009'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '82079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000262', name: 'Impact Drill Machine 13mm', categoryId: catId('PT-00000006'), brand: 'Generic', pricing: { basePrice: 2800, mrp: 3499, gstRate: 18, hsnCode: '84672900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000263', name: 'Magnetic Drill Machine', categoryId: catId('PT-00000007'), brand: 'Generic', pricing: { basePrice: 22000, mrp: 27499, gstRate: 18, hsnCode: '84672900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000264', name: 'Marbel Cutter', categoryId: catId('PT-00000014'), brand: 'Generic', pricing: { basePrice: 3500, mrp: 4299, gstRate: 18, hsnCode: '84672200' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000265', name: 'Silicon Gun', categoryId: catId('PT-00000025'), brand: 'Generic', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '84243090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000266', name: 'TCT Blade', categoryId: catId('PT-00000015'), brand: 'Bosch', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '82029900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000267', name: 'Vibrator for Concrete', categoryId: catId('PT-00000024'), brand: 'Generic', pricing: { basePrice: 4500, mrp: 5499, gstRate: 18, hsnCode: '84798990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000268', name: 'Wooddrill Bit', categoryId: catId('PT-00000012'), brand: 'Generic', pricing: { basePrice: 45, mrp: 59, gstRate: 18, hsnCode: '82079010' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000269', name: 'Aluminium Ladder', categoryId: catId('HW-00000001'), brand: 'Generic', pricing: { basePrice: 3500, mrp: 4299, gstRate: 18, hsnCode: '76109090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000270', name: 'Anchor Fastener', categoryId: catId('HW-00000002'), brand: 'Generic', pricing: { basePrice: 15, mrp: 19, gstRate: 18, hsnCode: '73181590' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000271', name: 'Auto Drain Valve Half Inch', categoryId: catId('HW-00000006'), brand: 'Techno', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '84818090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000272', name: 'Auto Level with Stand', categoryId: catId('HW-00000010'), brand: 'Generic', pricing: { basePrice: 8500, mrp: 10499, gstRate: 18, hsnCode: '90151000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000273', name: 'Butterfly Valve', categoryId: catId('HW-00000007'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '84818090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000274', name: 'Gas Cylinder Key Chain Block 5 Ton', categoryId: catId('HW-00000017'), brand: 'Generic', pricing: { basePrice: 12000, mrp: 14999, gstRate: 18, hsnCode: '84256900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000275', name: 'Champion Gasket', categoryId: catId('HW-00000019'), brand: 'Champion', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '84841090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000276', name: 'Chisel Set 500x500-5-400x400', categoryId: catId('HW-00000028'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 18, hsnCode: '82059090' }, inventory: { unit: 'set', packSize: 1, packLabel: '1 Set', packUom: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000277', name: 'D Shackle', categoryId: catId('HW-00000005'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '73259990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000278', name: 'Hassan Cloth', categoryId: catId('HW-00000027'), brand: 'Generic', pricing: { basePrice: 45, mrp: 59, gstRate: 18, hsnCode: '63079090' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000279', name: 'Emery Paper', categoryId: catId('HW-00000020'), brand: 'Generic', pricing: { basePrice: 12, mrp: 16, gstRate: 18, hsnCode: '68052000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Sheet', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000280', name: 'Floor Marking Tape', categoryId: catId('HW-00000024'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '39191090' }, inventory: { unit: 'roll', packSize: 1, packLabel: '1 Roll', packUom: 'roll', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000281', name: 'PP Rope', categoryId: catId('HW-00000023'), brand: 'Generic', pricing: { basePrice: 18, mrp: 23, gstRate: 18, hsnCode: '56079090' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000282', name: 'Paint Brush', categoryId: catId('HW-00000022'), brand: 'Generic', pricing: { basePrice: 35, mrp: 45, gstRate: 18, hsnCode: '96031090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000283', name: 'RSK Precision Master Level', categoryId: catId('HW-00000014'), brand: 'RSK', pricing: { basePrice: 2800, mrp: 3499, gstRate: 18, hsnCode: '90173090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000284', name: 'S.S Ball Valve', categoryId: catId('HW-00000008'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '84818090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000285', name: 'Solenoid Valve', categoryId: catId('HW-00000009'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '85059090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000286', name: 'Spray Gun', categoryId: catId('HW-00000025'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '84243090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000287', name: 'Rubber Hand Gloves', categoryId: catId('HW-00000027'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '63079090' }, inventory: { unit: 'pair', packSize: 1, packLabel: '1 Pair', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000288', name: 'Turn Buckle', categoryId: catId('HW-00000005'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '73259990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000289', name: 'Unbrako Nut Bolt', categoryId: catId('HW-00000003'), brand: 'Unbrako', pricing: { basePrice: 15, mrp: 19, gstRate: 18, hsnCode: '73181590' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000290', name: 'Vernier Caliper Manual', categoryId: catId('HW-00000011'), brand: 'Generic', pricing: { basePrice: 450, mrp: 559, gstRate: 18, hsnCode: '90173090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000291', name: 'Webbing Sling', categoryId: catId('HW-00000018'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '63079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000292', name: 'Wire Brush', categoryId: catId('HW-00000021'), brand: 'Generic', pricing: { basePrice: 80, mrp: 99, gstRate: 18, hsnCode: '96039000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000293', name: 'Freemans Indi Measuring Tape 3mtr', categoryId: catId('HW-00000013'), brand: 'Freemans', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000294', name: 'Freemans Measuring Tape 3mtr Basik', categoryId: catId('HW-00000013'), brand: 'Freemans', pricing: { basePrice: 150, mrp: 189, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000295', name: 'Freemans Measuring Tape 15mtr', categoryId: catId('HW-00000013'), brand: 'Freemans', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000296', name: 'Freemans Measuring Tape 30mtr', categoryId: catId('HW-00000013'), brand: 'Freemans', pricing: { basePrice: 550, mrp: 679, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000297', name: 'Freemans Measuring Tape Ikon 7.5mtr', categoryId: catId('HW-00000013'), brand: 'Freemans', pricing: { basePrice: 250, mrp: 319, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000298', name: 'Freemans Oil Dip Tape 15mtr SS', categoryId: catId('HW-00000016'), brand: 'Freemans', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000299', name: 'Freemans Rodo Meter', categoryId: catId('HW-00000015'), brand: 'Freemans', pricing: { basePrice: 1800, mrp: 2199, gstRate: 18, hsnCode: '90173090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000300', name: 'Freemans Snap Off Cutter', categoryId: catId('HW-00000029'), brand: 'Freemans', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '82141000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000301', name: 'Freemans Spirit Level 300mm', categoryId: catId('HW-00000014'), brand: 'Freemans', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '90173090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000302', name: 'Freemans Truflex Tailop Tape 3mtr', categoryId: catId('HW-00000013'), brand: 'Freemans', pricing: { basePrice: 220, mrp: 279, gstRate: 18, hsnCode: '90171000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000303', name: 'Mounted Bits', categoryId: catId('PT-00000021'), brand: 'Generic', pricing: { basePrice: 80, mrp: 99, gstRate: 18, hsnCode: '82079090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000304', name: 'Nozzle P80', categoryId: catId('HW-00000026'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '84818090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000305', name: 'Aluminium Ferrule', categoryId: catId('EP-00000003'), brand: 'Generic', pricing: { basePrice: 8, mrp: 10, gstRate: 18, hsnCode: '85369090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000306', name: 'Cable Tie', categoryId: catId('EP-00000004'), brand: 'Generic', pricing: { basePrice: 3, mrp: 4, gstRate: 18, hsnCode: '39262090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000307', name: 'Copper Cable Lugs', categoryId: catId('EP-00000005'), brand: 'Generic', pricing: { basePrice: 25, mrp: 32, gstRate: 18, hsnCode: '85369090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000308', name: 'Digital Multi Meter', categoryId: catId('EP-00000006'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '90303390' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000309', name: 'Electric Cable', categoryId: catId('EP-00000001'), brand: 'Generic', pricing: { basePrice: 45, mrp: 59, gstRate: 18, hsnCode: '85444990' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000310', name: 'Industrial Socket Panel', categoryId: catId('EP-00000008'), brand: 'Generic', pricing: { basePrice: 8500, mrp: 10499, gstRate: 18, hsnCode: '85369090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000311', name: 'L&T MCB', categoryId: catId('EP-00000007'), brand: 'L&T', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '85362000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000312', name: 'LED Flood Light', categoryId: catId('EP-00000009'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '94054090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000313', name: 'PVC Electric Tape', categoryId: catId('EP-00000012'), brand: 'Generic', pricing: { basePrice: 35, mrp: 45, gstRate: 18, hsnCode: '39199090' }, inventory: { unit: 'roll', packSize: 1, packLabel: '1 Roll', packUom: 'roll', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000314', name: 'PVC Insulated Wire', categoryId: catId('EP-00000002'), brand: 'Generic', pricing: { basePrice: 25, mrp: 32, gstRate: 18, hsnCode: '85444990' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000315', name: 'Top Socket', categoryId: catId('EP-00000010'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '85366900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000316', name: 'Trishul Top Socket', categoryId: catId('EP-00000011'), brand: 'Trishul', pricing: { basePrice: 150, mrp: 189, gstRate: 18, hsnCode: '85366900' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000317', name: 'Aluminium Gas Cylinders', categoryId: catId('MP-00000002'), brand: 'Generic', pricing: { basePrice: 8500, mrp: 10499, gstRate: 12, hsnCode: '76129090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000318', name: 'Bottle Flow Meter', categoryId: catId('MP-00000008'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 12, hsnCode: '90262000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000319', name: 'B-Type Cylinder Trolley', categoryId: catId('MP-00000012'), brand: 'Generic', pricing: { basePrice: 2800, mrp: 3499, gstRate: 18, hsnCode: '87168090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000320', name: 'Medical Oxygen Flow Meter', categoryId: catId('MP-00000007'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2199, gstRate: 12, hsnCode: '90262000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000321', name: 'Medical Valves Pin Index', categoryId: catId('MP-00000010'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 12, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000322', name: 'Mox Regulator', categoryId: catId('MP-00000009'), brand: 'Generic', pricing: { basePrice: 1500, mrp: 1849, gstRate: 12, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000323', name: 'Oxygen Concentrator', categoryId: catId('MP-00000003'), brand: 'Generic', pricing: { basePrice: 35000, mrp: 43499, gstRate: 12, hsnCode: '90192090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000324', name: 'Oxygen Cylinder Valve', categoryId: catId('MP-00000011'), brand: 'Generic', pricing: { basePrice: 650, mrp: 799, gstRate: 12, hsnCode: '84813090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000325', name: 'Oxygen Gas Cylinder', categoryId: catId('MP-00000001'), brand: 'Generic', pricing: { basePrice: 4500, mrp: 5499, gstRate: 12, hsnCode: '73110090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000326', name: 'Oxygen Gas Filling Pipe', categoryId: catId('MP-00000005'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 12, hsnCode: '39173990' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000327', name: 'Oxygen Gas Manifold', categoryId: catId('MP-00000006'), brand: 'Generic', pricing: { basePrice: 12000, mrp: 14999, gstRate: 12, hsnCode: '73269090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000328', name: 'Oxygen Mask', categoryId: catId('MP-00000004'), brand: 'Generic', pricing: { basePrice: 45, mrp: 59, gstRate: 12, hsnCode: '90192090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000329', name: 'Agricultural Belcha', categoryId: catId('ST-00000001'), brand: 'Generic', pricing: { basePrice: 350, mrp: 449, gstRate: 18, hsnCode: '82011000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000330', name: 'Agricultural Karni', categoryId: catId('ST-00000002'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '82019000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000331', name: 'Agricultural Phawda', categoryId: catId('ST-00000003'), brand: 'Generic', pricing: { basePrice: 280, mrp: 349, gstRate: 18, hsnCode: '82011000' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000332', name: 'Blackstone 20mm', categoryId: catId('ST-00000004'), brand: 'Generic', pricing: { basePrice: 1200, mrp: 1499, gstRate: 5, hsnCode: '25171000' }, inventory: { unit: 'ton', packSize: 1, packLabel: '1 Ton', packUom: 'ton', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000333', name: 'Bricks', categoryId: catId('ST-00000005'), brand: 'Generic', pricing: { basePrice: 8, mrp: 10, gstRate: 5, hsnCode: '69010090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000334', name: 'Cement', categoryId: catId('ST-00000006'), brand: 'Ultratech', pricing: { basePrice: 380, mrp: 469, gstRate: 28, hsnCode: '25232990' }, inventory: { unit: 'bag', packSize: 1, packLabel: '50 Kg Bag', packUom: 'bag', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000335', name: 'Coarse Sand', categoryId: catId('ST-00000007'), brand: 'Generic', pricing: { basePrice: 800, mrp: 999, gstRate: 5, hsnCode: '25051090' }, inventory: { unit: 'ton', packSize: 1, packLabel: '1 Ton', packUom: 'ton', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000336', name: 'Concrete Cube Moulds', categoryId: catId('ST-00000020'), brand: 'Generic', pricing: { basePrice: 850, mrp: 1049, gstRate: 18, hsnCode: '73269090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000337', name: 'Concrete Mixer Machine', categoryId: catId('ST-00000019'), brand: 'Generic', pricing: { basePrice: 22000, mrp: 27499, gstRate: 18, hsnCode: '84742090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000338', name: 'Iron Nails', categoryId: catId('ST-00000016'), brand: 'Generic', pricing: { basePrice: 80, mrp: 99, gstRate: 18, hsnCode: '73170090' }, inventory: { unit: 'kg', packSize: 1, packLabel: '1 Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000339', name: 'Iron Tasla', categoryId: catId('ST-00000017'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '73239390' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000340', name: 'M.S Angle', categoryId: catId('ST-00000010'), brand: 'Sail', pricing: { basePrice: 65, mrp: 80, gstRate: 18, hsnCode: '72163100' }, inventory: { unit: 'kg', packSize: 1, packLabel: 'Per Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000341', name: 'M.S Binding Wire', categoryId: catId('ST-00000011'), brand: 'Generic', pricing: { basePrice: 55, mrp: 68, gstRate: 18, hsnCode: '72179090' }, inventory: { unit: 'kg', packSize: 1, packLabel: 'Per Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000342', name: 'M.S Channels', categoryId: catId('ST-00000012'), brand: 'Sail', pricing: { basePrice: 68, mrp: 84, gstRate: 18, hsnCode: '72163200' }, inventory: { unit: 'kg', packSize: 1, packLabel: 'Per Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000343', name: 'M.S Flat', categoryId: catId('ST-00000013'), brand: 'Sail', pricing: { basePrice: 62, mrp: 77, gstRate: 18, hsnCode: '72164000' }, inventory: { unit: 'kg', packSize: 1, packLabel: 'Per Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000344', name: 'Plumb', categoryId: catId('ST-00000024'), brand: 'Generic', pricing: { basePrice: 180, mrp: 229, gstRate: 18, hsnCode: '90179090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000345', name: 'Plywood', categoryId: catId('ST-00000008'), brand: 'Generic', pricing: { basePrice: 1800, mrp: 2249, gstRate: 18, hsnCode: '44121090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000346', name: 'S.S Pipe 304', categoryId: catId('ST-00000014'), brand: 'Generic', pricing: { basePrice: 450, mrp: 559, gstRate: 18, hsnCode: '73042990' }, inventory: { unit: 'meter', packSize: 1, packLabel: 'Per Meter', packUom: 'meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000347', name: 'Scaffolding', categoryId: catId('ST-00000021'), brand: 'Generic', pricing: { basePrice: 2200, mrp: 2699, gstRate: 18, hsnCode: '73089090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000348', name: 'Shuttering Clamp', categoryId: catId('ST-00000022'), brand: 'Generic', pricing: { basePrice: 35, mrp: 45, gstRate: 18, hsnCode: '73269090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000349', name: 'Swan Timber', categoryId: catId('ST-00000009'), brand: 'Generic', pricing: { basePrice: 28000, mrp: 34999, gstRate: 12, hsnCode: '44039990' }, inventory: { unit: 'cubic_meter', packSize: 1, packLabel: 'Per Cubic Meter', packUom: 'cubic_meter', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000350', name: 'TMT Bars', categoryId: catId('ST-00000015'), brand: 'Sail', pricing: { basePrice: 62, mrp: 77, gstRate: 18, hsnCode: '72142000' }, inventory: { unit: 'kg', packSize: 1, packLabel: 'Per Kg', packUom: 'kg', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000351', name: 'UPVC and CPVC Pipes and Fittings', categoryId: catId('ST-00000018'), brand: 'Generic', pricing: { basePrice: 120, mrp: 149, gstRate: 18, hsnCode: '39172390' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000352', name: 'Wheel Barrow', categoryId: catId('ST-00000023'), brand: 'Generic', pricing: { basePrice: 2800, mrp: 3499, gstRate: 18, hsnCode: '87168090' }, inventory: { unit: 'piece', packSize: 1, packLabel: '1 Piece', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  console.log(`📦 Total Products: ${products.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CUSTOMER 1 — Pranshu's Company (Indore HQ, 5 branches across India)
  // ══════════════════════════════════════════════════════════════════════════

  const pranshuMain = await Customer.create({
    companyName: "Pranshu's Company",
    customerType: 'main_admin',
    customerCode: 'CUST242017671',
    clientHandle: 'pranshu-co',
    contactDetails: { primaryContact: 'Pranshu Agrawal', email: 'work.pranshu1607@gmail.com', phone: '9912636237', alternatePhone: '9912378623' },
    billToAddress: { addressLine1: '101, Kalani Nagar', addressLine2: 'Near Brilliant Convention Centre', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010', country: 'India' },
    shipToAddress: { addressLine1: '101, Kalani Nagar', addressLine2: 'Near Brilliant Convention Centre', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010', country: 'India' },
    gstin: '23AQUPA5166F1Z5', panNumber: 'AQUPA5166F', gstStateCode: '23', gstTradeName: "Pranshu's Company",
    addresses: { billing: { street: '101, Kalani Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010', country: 'India' }, shipping: [{ street: '101, Kalani Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010', isDefault: true }] },
    locations: [{ name: "Pranshu's Company HQ", type: 'office', address: { street: '101, Kalani Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' }, monthlyBudget: 500000, budgetUsed: 0, budgetPeriod: 'monthly', isActive: true }],
    settings: { accessModes: ['web', 'mobile'], paymentTerms: 'net_30', approvalRequired: true, byvEnabled: false },
    isActive: true
  });

  // Branch 1 — Mumbai (Maharashtra)
  const pranshuMumbai = await Customer.create({
    companyName: 'Mumbai', customerType: 'branch', customerCode: 'CUST809658310',
    branchCode: 'BR809658276', branchName: 'Mumbai',
    parentCustomerId: pranshuMain._id, mainAdminId: pranshuMain._id,
    gstin: '27BQKPA4321L1Z8', panNumber: 'BQKPA4321L', gstStateCode: '27', gstTradeName: "Pranshu's Company Mumbai",
    contactDetails: { primaryContact: 'Akash Mehta', email: 'akash.mehta@pranshu.com', phone: '9821456789' },
    billToAddress: { addressLine1: '504, Lodha Supremus', addressLine2: 'Powai', city: 'Mumbai', state: 'Maharashtra', pincode: '400076', country: 'India' },
    shipToAddress: { addressLine1: '504, Lodha Supremus', addressLine2: 'Powai', city: 'Mumbai', state: 'Maharashtra', pincode: '400076', country: 'India' },
    addresses: { billing: { street: '504, Lodha Supremus, Powai', city: 'Mumbai', state: 'Maharashtra', pincode: '400076', country: 'India' }, shipping: [{ street: '504, Lodha Supremus, Powai', city: 'Mumbai', state: 'Maharashtra', pincode: '400076', isDefault: true }] },
    locations: [{ name: 'Mumbai Branch Office', type: 'office', address: { street: '504, Lodha Supremus, Powai', city: 'Mumbai', state: 'Maharashtra', pincode: '400076' }, monthlyBudget: 300000, budgetUsed: 0, budgetPeriod: 'monthly', isActive: true }],
    settings: { accessModes: ['web', 'mobile'], paymentTerms: 'advance', approvalRequired: true, byvEnabled: false },
    isActive: true
  });

  // Branch 2 — Hyderabad (Telangana)
  const pranshuHyderabad = await Customer.create({
    companyName: 'Hyderabad', customerType: 'branch', customerCode: 'CUST133716022',
    branchCode: 'BR133716374', branchName: 'Hyderabad',
    parentCustomerId: pranshuMain._id, mainAdminId: pranshuMain._id,
    gstin: '36AADCP7891K1Z9', panNumber: 'AADCP7891K', gstStateCode: '36', gstTradeName: "Pranshu's Company Hyderabad",
    contactDetails: { primaryContact: 'Simran Kaur', email: 'simran.kaur@pranshu.com', phone: '9989273891' },
    billToAddress: { addressLine1: '302, Cyber Towers', addressLine2: 'HITEC City', city: 'Hyderabad', state: 'Telangana', pincode: '500081', country: 'India' },
    shipToAddress: { addressLine1: '302, Cyber Towers', addressLine2: 'HITEC City', city: 'Hyderabad', state: 'Telangana', pincode: '500081', country: 'India' },
    addresses: { billing: { street: '302, Cyber Towers, HITEC City', city: 'Hyderabad', state: 'Telangana', pincode: '500081', country: 'India' }, shipping: [{ street: '302, Cyber Towers, HITEC City', city: 'Hyderabad', state: 'Telangana', pincode: '500081', isDefault: true }] },
    locations: [{ name: 'Hyderabad Branch Office', type: 'office', address: { street: '302, Cyber Towers, HITEC City', city: 'Hyderabad', state: 'Telangana', pincode: '500081' }, monthlyBudget: 250000, budgetUsed: 0, budgetPeriod: 'monthly', isActive: true }],
    settings: { accessModes: ['web'], paymentTerms: 'net_30', approvalRequired: true, byvEnabled: false },
    isActive: true
  });

  // Branch 3 — Chennai (Tamil Nadu)
  const pranshuChennai = await Customer.create({
    companyName: 'Chennai', customerType: 'branch', customerCode: 'CUST374821056',
    branchCode: 'BR374821056', branchName: 'Chennai',
    parentCustomerId: pranshuMain._id, mainAdminId: pranshuMain._id,
    gstin: '33BQKPA5166F1Z1', panNumber: 'BQKPA5166F', gstStateCode: '33', gstTradeName: "Pranshu's Company Chennai",
    contactDetails: { primaryContact: 'Kavitha Rajan', email: 'kavitha.rajan@pranshu.com', phone: '9444123456' },
    billToAddress: { addressLine1: '14, Anna Salai', addressLine2: 'Teynampet', city: 'Chennai', state: 'Tamil Nadu', pincode: '600018', country: 'India' },
    shipToAddress: { addressLine1: '14, Anna Salai', addressLine2: 'Teynampet', city: 'Chennai', state: 'Tamil Nadu', pincode: '600018', country: 'India' },
    addresses: { billing: { street: '14, Anna Salai, Teynampet', city: 'Chennai', state: 'Tamil Nadu', pincode: '600018', country: 'India' }, shipping: [{ street: '14, Anna Salai, Teynampet', city: 'Chennai', state: 'Tamil Nadu', pincode: '600018', isDefault: true }] },
    locations: [{ name: 'Chennai Branch Office', type: 'office', address: { street: '14, Anna Salai, Teynampet', city: 'Chennai', state: 'Tamil Nadu', pincode: '600018' }, monthlyBudget: 280000, budgetUsed: 0, budgetPeriod: 'monthly', isActive: true }],
    settings: { accessModes: ['web', 'mobile'], paymentTerms: 'net_30', approvalRequired: true, byvEnabled: false },
    isActive: true
  });

  // Branch 4 — Bengaluru (Karnataka)
  const pranshuBengaluru = await Customer.create({
    companyName: 'Bengaluru', customerType: 'branch', customerCode: 'CUST485932167',
    branchCode: 'BR485932167', branchName: 'Bengaluru',
    parentCustomerId: pranshuMain._id, mainAdminId: pranshuMain._id,
    gstin: '29CQKPA5166F1Z3', panNumber: 'CQKPA5166F', gstStateCode: '29', gstTradeName: "Pranshu's Company Bengaluru",
    contactDetails: { primaryContact: 'Suresh Nair', email: 'suresh.nair@pranshu.com', phone: '9880234567' },
    billToAddress: { addressLine1: '56, MG Road', addressLine2: 'Shivaji Nagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', country: 'India' },
    shipToAddress: { addressLine1: '56, MG Road', addressLine2: 'Shivaji Nagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', country: 'India' },
    addresses: { billing: { street: '56, MG Road, Shivaji Nagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', country: 'India' }, shipping: [{ street: '56, MG Road, Shivaji Nagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', isDefault: true }] },
    locations: [{ name: 'Bengaluru Branch Office', type: 'office', address: { street: '56, MG Road, Shivaji Nagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' }, monthlyBudget: 320000, budgetUsed: 0, budgetPeriod: 'monthly', isActive: true }],
    settings: { accessModes: ['web', 'mobile'], paymentTerms: 'net_30', approvalRequired: true, byvEnabled: false },
    isActive: true
  });

  // Branch 5 — Kolkata (West Bengal)
  const pranshuKolkata = await Customer.create({
    companyName: 'Kolkata', customerType: 'branch', customerCode: 'CUST596043278',
    branchCode: 'BR596043278', branchName: 'Kolkata',
    parentCustomerId: pranshuMain._id, mainAdminId: pranshuMain._id,
    gstin: '19DQKPA5166F1Z5', panNumber: 'DQKPA5166F', gstStateCode: '19', gstTradeName: "Pranshu's Company Kolkata",
    contactDetails: { primaryContact: 'Debashish Bose', email: 'debashish.bose@pranshu.com', phone: '9831345678' },
    billToAddress: { addressLine1: '22, Park Street', addressLine2: 'Park Circus', city: 'Kolkata', state: 'West Bengal', pincode: '700016', country: 'India' },
    shipToAddress: { addressLine1: '22, Park Street', addressLine2: 'Park Circus', city: 'Kolkata', state: 'West Bengal', pincode: '700016', country: 'India' },
    addresses: { billing: { street: '22, Park Street, Park Circus', city: 'Kolkata', state: 'West Bengal', pincode: '700016', country: 'India' }, shipping: [{ street: '22, Park Street, Park Circus', city: 'Kolkata', state: 'West Bengal', pincode: '700016', isDefault: true }] },
    locations: [{ name: 'Kolkata Branch Office', type: 'office', address: { street: '22, Park Street, Park Circus', city: 'Kolkata', state: 'West Bengal', pincode: '700016' }, monthlyBudget: 260000, budgetUsed: 0, budgetPeriod: 'monthly', isActive: true }],
    settings: { accessModes: ['web'], paymentTerms: 'net_30', approvalRequired: true, byvEnabled: false },
    isActive: true
  });

  console.log(`🏢 Pranshu's Company: HQ (Indore) + 5 branches (Mumbai, Hyderabad, Chennai, Bengaluru, Kolkata)`);

  // ══════════════════════════════════════════════════════════════════════════
  // CUSTOMER 2 — Nexus Trading Co. (Delhi HQ, Indore branch)
  // ══════════════════════════════════════════════════════════════════════════

  const nexusMain = await Customer.create({
    companyName: 'Nexus Trading Co.',
    customerType: 'main_admin',
    customerCode: 'CUST551892034',
    clientHandle: 'nexus-trading',
    contactDetails: {
      primaryContact: 'Vikram Malhotra',
      email: 'vikram@nexustrading.in',
      phone: '9811023456',
      alternatePhone: '9811023457'
    },
    billToAddress: {
      addressLine1: '12, Barakhamba Road',
      addressLine2: 'Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '12, Barakhamba Road',
      addressLine2: 'Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
      country: 'India'
    },
    gstNumber: '07AABCN1234M1Z5',
    panNumber: 'AABCN1234M',
    addresses: {
      billing: {
        street: '12, Barakhamba Road, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001',
        country: 'India'
      },
      shipping: [{
        street: '12, Barakhamba Road, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Nexus Trading HQ',
      type: 'office',
      address: {
        street: '12, Barakhamba Road, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001'
      },
      monthlyBudget: 800000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web', 'mobile'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  const nexusIndore = await Customer.create({
    companyName: 'Indore',
    customerType: 'branch',
    customerCode: 'CUST551892178',
    branchCode: 'BR551892201',
    branchName: 'Indore',
    parentCustomerId: nexusMain._id,
    mainAdminId: nexusMain._id,
    gstin: '23AABCN1234M1Z7',
    gstStateCode: '23',
    gstTradeName: 'Nexus Trading Co. Indore',
    gstNumber: '23AABCN1234M1Z7',
    panNumber: 'AABCN1234M',
    contactDetails: {
      primaryContact: 'Rohit Joshi',
      email: 'rohit.joshi@nexustrading.in',
      phone: '9826012345',
      alternatePhone: '9826012346'
    },
    billToAddress: {
      addressLine1: '45, Vijay Nagar Square',
      addressLine2: 'Near Bombay Hospital',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '45, Vijay Nagar Square',
      addressLine2: 'Near Bombay Hospital',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      country: 'India'
    },
    addresses: {
      billing: {
        street: '45, Vijay Nagar Square, Near Bombay Hospital',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        country: 'India'
      },
      shipping: [{
        street: '45, Vijay Nagar Square, Near Bombay Hospital',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Nexus Indore Branch Office',
      type: 'office',
      address: {
        street: '45, Vijay Nagar Square',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010'
      },
      monthlyBudget: 200000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web', 'mobile'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  // ══════════════════════════════════════════════════════════════════════════
  // USERS
  // ══════════════════════════════════════════════════════════════════════════

  const users = await User.create([
    // ── Super Admin ──
    {
      email: 'admin@tradenxt.com',
      password: 'password123',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      userType: 'super_admin',
      isActive: true
    },

    // ── Pranshu's Company — HQ Users ──
    { email: 'central@pranshu.com', password: 'password123', firstName: 'Pranshu', lastName: 'Agrawal', phone: '9912636237', role: 'central_admin', userType: 'central_admin', customerId: pranshuMain._id, isActive: true },
    { email: 'branch@pranshu.com', password: 'password123', firstName: 'Neha', lastName: 'Verma', phone: '9182349080', role: 'branch_admin', userType: 'branch_admin', customerId: pranshuMain._id, isActive: true },

    // ── Pranshu's Company — Mumbai Branch ──
    { email: 'central.mumbai@pranshu.com', password: 'password123', firstName: 'Akash', lastName: 'Mehta', phone: '9821456789', role: 'central_admin', userType: 'central_admin', customerId: pranshuMain._id, branchId: pranshuMumbai._id, isActive: true },
    { email: 'branch.mumbai@pranshu.com', password: 'password123', firstName: 'Priya', lastName: 'Deshmukh', phone: '9821567890', role: 'branch_admin', userType: 'branch_admin', customerId: pranshuMain._id, branchId: pranshuMumbai._id, isActive: true },

    // ── Pranshu's Company — Hyderabad Branch ──
    { email: 'central.hyd@pranshu.com', password: 'password123', firstName: 'Simran', lastName: 'Kaur', phone: '9989273891', role: 'central_admin', userType: 'central_admin', customerId: pranshuMain._id, branchId: pranshuHyderabad._id, canApproveOrders: true, isActive: true },
    { email: 'branch.hyd@pranshu.com', password: 'password123', firstName: 'Arjun', lastName: 'Reddy', phone: '9989384567', role: 'branch_admin', userType: 'branch_admin', customerId: pranshuMain._id, branchId: pranshuHyderabad._id, isActive: true },

    // ── Pranshu's Company — Chennai Branch ──
    { email: 'central.chennai@pranshu.com', password: 'password123', firstName: 'Kavitha', lastName: 'Rajan', phone: '9444123456', role: 'central_admin', userType: 'central_admin', customerId: pranshuMain._id, branchId: pranshuChennai._id, canApproveOrders: true, isActive: true },
    { email: 'branch.chennai@pranshu.com', password: 'password123', firstName: 'Murugan', lastName: 'Pillai', phone: '9444234567', role: 'branch_admin', userType: 'branch_admin', customerId: pranshuMain._id, branchId: pranshuChennai._id, isActive: true },

    // ── Pranshu's Company — Bengaluru Branch ──
    { email: 'central.blr@pranshu.com', password: 'password123', firstName: 'Suresh', lastName: 'Nair', phone: '9880234567', role: 'central_admin', userType: 'central_admin', customerId: pranshuMain._id, branchId: pranshuBengaluru._id, canApproveOrders: true, isActive: true },
    { email: 'branch.blr@pranshu.com', password: 'password123', firstName: 'Ananya', lastName: 'Hegde', phone: '9880345678', role: 'branch_admin', userType: 'branch_admin', customerId: pranshuMain._id, branchId: pranshuBengaluru._id, isActive: true },

    // ── Pranshu's Company — Kolkata Branch ──
    { email: 'central.kol@pranshu.com', password: 'password123', firstName: 'Debashish', lastName: 'Bose', phone: '9831345678', role: 'central_admin', userType: 'central_admin', customerId: pranshuMain._id, branchId: pranshuKolkata._id, canApproveOrders: true, isActive: true },
    { email: 'branch.kol@pranshu.com', password: 'password123', firstName: 'Ritika', lastName: 'Banerjee', phone: '9831456789', role: 'branch_admin', userType: 'branch_admin', customerId: pranshuMain._id, branchId: pranshuKolkata._id, isActive: true },

    // ── Nexus Trading Co. — HQ Users (Delhi) ──
    {
      email: 'vikram@nexustrading.in',
      password: 'password123',
      firstName: 'Vikram',
      lastName: 'Malhotra',
      phone: '9811023456',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: nexusMain._id,
      isActive: true
    },
    {
      email: 'anita@nexustrading.in',
      password: 'password123',
      firstName: 'Anita',
      lastName: 'Kapoor',
      phone: '9811034567',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: nexusMain._id,
      isActive: true
    },

    // ── Nexus Trading Co. — Indore Branch Users ──
    {
      email: 'rohit@nexustrading.in',
      password: 'password123',
      firstName: 'Rohit',
      lastName: 'Joshi',
      phone: '9826012345',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: nexusMain._id,
      branchId: nexusIndore._id,
      canApproveOrders: true,
      isActive: true
    },
    {
      email: 'meena@nexustrading.in',
      password: 'password123',
      firstName: 'Meena',
      lastName: 'Patel',
      phone: '9826023456',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: nexusMain._id,
      branchId: nexusIndore._id,
      isActive: true
    }
  ]);

  // User references
  const userByEmail = (email) => users.find(u => u.email === email)._id;

  // ══════════════════════════════════════════════════════════════════════════
  // CUSTOMER PRODUCT CATALOG — assign all products to all customers
  // ══════════════════════════════════════════════════════════════════════════

  const allCustomers = [pranshuMain, pranshuMumbai, pranshuHyderabad, pranshuChennai, pranshuBengaluru, pranshuKolkata, nexusMain, nexusIndore];
  const catalogOps = [];
  for (const cust of allCustomers) {
    for (const prod of products) {
      catalogOps.push({
        updateOne: {
          filter: { customerId: cust._id, productId: prod._id },
          update: { $setOnInsert: { customerId: cust._id, productId: prod._id, customPrice: prod.pricing?.basePrice || 0, isActive: true } },
          upsert: true
        }
      });
    }
  }
  await CustomerProductCatalog.bulkWrite(catalogOps);
  console.log(`📎 Catalog entries: ${catalogOps.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Pranshu's Company HQ (20 products, valid 1 year)
  // ══════════════════════════════════════════════════════════════════════════

  const prd = (sku) => products.find(p => p.sku === sku)._id;
  const rcValidFrom = new Date('2025-01-01');
  const rcValidTo = new Date('2026-12-31');

  const clientRateCardsHQ = await ClientRateCard.create([
    { customerId: pranshuMain._id, productId: prd('PRD00000011'), basePrice: 1200, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Taski R1' },
    { customerId: pranshuMain._id, productId: prd('PRD00000016'), basePrice: 720, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Taski R6' },
    { customerId: pranshuMain._id, productId: prd('PRD00000017'), basePrice: 620, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Taski R7' },
    { customerId: pranshuMain._id, productId: prd('PRD00000023'), basePrice: 140, unit: 'pack', hsnCode: '48181090', gstRate: 12, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Toilet Roll' },
    { customerId: pranshuMain._id, productId: prd('PRD00000034'), basePrice: 200, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Harpic 500ml' },
    { customerId: pranshuMain._id, productId: prd('PRD00000039'), basePrice: 108, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Lizol 500ml' },
    { customerId: pranshuMain._id, productId: prd('PRD00000043'), basePrice: 34, unit: 'piece', hsnCode: '33074900', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Odonil 50gm Cube' },
    { customerId: pranshuMain._id, productId: prd('PRD00000066'), basePrice: 68, unit: 'piece', hsnCode: '34013000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Dettol Pump 200ml' },
    { customerId: pranshuMain._id, productId: prd('PRD00000074'), basePrice: 68, unit: 'can', hsnCode: '38089400', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Generic White Phenyl 5 Ltr' },
    { customerId: pranshuMain._id, productId: prd('PRD00000096'), basePrice: 28, unit: 'piece', hsnCode: '34029090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Generic Urinal Screen' },
    { customerId: pranshuMain._id, productId: prd('PRD00000104'), basePrice: 62, unit: 'piece', hsnCode: '96031000', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Soft Broom Steel Pipe 300gm' },
    { customerId: pranshuMain._id, productId: prd('PRD00000110'), basePrice: 95, unit: 'piece', hsnCode: '96039000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Wiper 21inch' },
    { customerId: pranshuMain._id, productId: prd('PRD00000127'), basePrice: 78, unit: 'piece', hsnCode: '68053000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Scotch Brite' },
    { customerId: pranshuMain._id, productId: prd('PRD00000132'), basePrice: 120, unit: 'piece', hsnCode: '63079090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Safety Mask' },
    { customerId: pranshuMain._id, productId: prd('PRD00000197'), basePrice: 720, unit: 'piece', hsnCode: '62113990', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Boiler Suit' },
    { customerId: pranshuMain._id, productId: prd('PRD00000203'), basePrice: 50, unit: 'pair', hsnCode: '39261090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Hand Gloves Dotted' },
    { customerId: pranshuMain._id, productId: prd('PRD00000213'), basePrice: 275, unit: 'piece', hsnCode: '65119090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Safety Helmet' },
    { customerId: pranshuMain._id, productId: prd('PRD00000246'), basePrice: 52, unit: 'piece', hsnCode: '68042290', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Bosch Cutting Wheel' },
    { customerId: pranshuMain._id, productId: prd('PRD00000279'), basePrice: 14, unit: 'piece', hsnCode: '68052000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for Emery Paper' },
    { customerId: pranshuMain._id, productId: prd('PRD00000313'), basePrice: 40, unit: 'roll', hsnCode: '39199090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Negotiated rate for PVC Electric Tape' },
  ]);

  console.log(`💳 Client Rate Cards — HQ (Indore): ${clientRateCardsHQ.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Mumbai Branch (20 products, slightly higher prices)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsMumbai = await ClientRateCard.create([
    { customerId: pranshuMumbai._id, productId: prd('PRD00000034'), basePrice: 210, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Mumbai rate for Harpic 500ml' },
    { customerId: pranshuMumbai._id, productId: prd('PRD00000066'), basePrice: 72, unit: 'piece', hsnCode: '34013000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Mumbai rate for Dettol Pump 200ml' },
    { customerId: pranshuMumbai._id, productId: prd('PRD00000110'), basePrice: 100, unit: 'piece', hsnCode: '96039000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Mumbai rate for Wiper 21inch' },
    { customerId: pranshuMumbai._id, productId: prd('PRD00000197'), basePrice: 750, unit: 'piece', hsnCode: '62113990', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Mumbai rate for Boiler Suit' },
    { customerId: pranshuMumbai._id, productId: prd('PRD00000313'), basePrice: 42, unit: 'roll', hsnCode: '39199090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Mumbai rate for PVC Electric Tape' },
  ]);

  console.log(`💳 Client Rate Cards — Mumbai: ${clientRateCardsMumbai.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Hyderabad Branch (20 products)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsHyderabad = await ClientRateCard.create([
    { customerId: pranshuHyderabad._id, productId: prd('PRD00000011'), basePrice: 1220, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Hyderabad rate for Taski R1' },
    { customerId: pranshuHyderabad._id, productId: prd('PRD00000043'), basePrice: 35, unit: 'piece', hsnCode: '33074900', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Hyderabad rate for Odonil 50gm Cube' },
    { customerId: pranshuHyderabad._id, productId: prd('PRD00000096'), basePrice: 29, unit: 'piece', hsnCode: '34029090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Hyderabad rate for Generic Urinal Screen' },
    { customerId: pranshuHyderabad._id, productId: prd('PRD00000127'), basePrice: 80, unit: 'piece', hsnCode: '68053000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Hyderabad rate for Scotch Brite' },
    { customerId: pranshuHyderabad._id, productId: prd('PRD00000213'), basePrice: 278, unit: 'piece', hsnCode: '65119090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Hyderabad rate for Safety Helmet' },
  ]);

  console.log(`💳 Client Rate Cards — Hyderabad: ${clientRateCardsHyderabad.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Chennai Branch (20 products)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsChennai = await ClientRateCard.create([
    { customerId: pranshuChennai._id, productId: prd('PRD00000017'), basePrice: 635, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Chennai rate for Taski R7' },
    { customerId: pranshuChennai._id, productId: prd('PRD00000039'), basePrice: 110, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Chennai rate for Lizol 500ml' },
    { customerId: pranshuChennai._id, productId: prd('PRD00000074'), basePrice: 69, unit: 'can', hsnCode: '38089400', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Chennai rate for Generic White Phenyl 5 Ltr' },
    { customerId: pranshuChennai._id, productId: prd('PRD00000203'), basePrice: 51, unit: 'pair', hsnCode: '39261090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Chennai rate for Hand Gloves Dotted' },
    { customerId: pranshuChennai._id, productId: prd('PRD00000246'), basePrice: 53, unit: 'piece', hsnCode: '68042290', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Chennai rate for Bosch Cutting Wheel' },
  ]);

  console.log(`💳 Client Rate Cards — Chennai: ${clientRateCardsChennai.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Bengaluru Branch (20 products)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsBengaluru = await ClientRateCard.create([
    { customerId: pranshuBengaluru._id, productId: prd('PRD00000023'), basePrice: 144, unit: 'pack', hsnCode: '48181090', gstRate: 12, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Bengaluru rate for Toilet Roll' },
    { customerId: pranshuBengaluru._id, productId: prd('PRD00000104'), basePrice: 64, unit: 'piece', hsnCode: '96031000', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Bengaluru rate for Soft Broom Steel Pipe 300gm' },
    { customerId: pranshuBengaluru._id, productId: prd('PRD00000132'), basePrice: 123, unit: 'piece', hsnCode: '63079090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Bengaluru rate for Safety Mask' },
    { customerId: pranshuBengaluru._id, productId: prd('PRD00000279'), basePrice: 15, unit: 'piece', hsnCode: '68052000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Bengaluru rate for Emery Paper' },
    { customerId: pranshuBengaluru._id, productId: prd('PRD00000246'), basePrice: 54, unit: 'piece', hsnCode: '68042290', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Bengaluru rate for Bosch Cutting Wheel' },
  ]);

  console.log(`💳 Client Rate Cards — Bengaluru: ${clientRateCardsBengaluru.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Kolkata Branch (20 products)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsKolkata = await ClientRateCard.create([
    { customerId: pranshuKolkata._id, productId: prd('PRD00000016'), basePrice: 725, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Kolkata rate for Taski R6' },
    { customerId: pranshuKolkata._id, productId: prd('PRD00000074'), basePrice: 69, unit: 'can', hsnCode: '38089400', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Kolkata rate for Generic White Phenyl 5 Ltr' },
    { customerId: pranshuKolkata._id, productId: prd('PRD00000104'), basePrice: 62, unit: 'piece', hsnCode: '96031000', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Kolkata rate for Soft Broom Steel Pipe 300gm' },
    { customerId: pranshuKolkata._id, productId: prd('PRD00000132'), basePrice: 121, unit: 'piece', hsnCode: '63079090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Kolkata rate for Safety Mask' },
    { customerId: pranshuKolkata._id, productId: prd('PRD00000203'), basePrice: 50, unit: 'pair', hsnCode: '39261090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Kolkata rate for Hand Gloves Dotted' },
  ]);

  console.log(`💳 Client Rate Cards — Kolkata: ${clientRateCardsKolkata.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Nexus Trading HQ (Delhi, 20 products)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsNexusHQ = await ClientRateCard.create([
    { customerId: nexusMain._id, productId: prd('PRD00000011'), basePrice: 1235, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Taski R1' },
    { customerId: nexusMain._id, productId: prd('PRD00000016'), basePrice: 738, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Taski R6' },
    { customerId: nexusMain._id, productId: prd('PRD00000017'), basePrice: 636, unit: 'can', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Taski R7' },
    { customerId: nexusMain._id, productId: prd('PRD00000023'), basePrice: 143, unit: 'pack', hsnCode: '48181090', gstRate: 12, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Toilet Roll' },
    { customerId: nexusMain._id, productId: prd('PRD00000034'), basePrice: 206, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Harpic 500ml' },
    { customerId: nexusMain._id, productId: prd('PRD00000039'), basePrice: 111, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Lizol 500ml' },
    { customerId: nexusMain._id, productId: prd('PRD00000043'), basePrice: 36, unit: 'piece', hsnCode: '33074900', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Odonil 50gm Cube' },
    { customerId: nexusMain._id, productId: prd('PRD00000066'), basePrice: 71, unit: 'piece', hsnCode: '34013000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Dettol Pump 200ml' },
    { customerId: nexusMain._id, productId: prd('PRD00000074'), basePrice: 71, unit: 'can', hsnCode: '38089400', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Generic White Phenyl 5 Ltr' },
    { customerId: nexusMain._id, productId: prd('PRD00000096'), basePrice: 30, unit: 'piece', hsnCode: '34029090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Generic Urinal Screen' },
    { customerId: nexusMain._id, productId: prd('PRD00000104'), basePrice: 64, unit: 'piece', hsnCode: '96031000', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Soft Broom Steel Pipe 300gm' },
    { customerId: nexusMain._id, productId: prd('PRD00000110'), basePrice: 98, unit: 'piece', hsnCode: '96039000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Wiper 21inch' },
    { customerId: nexusMain._id, productId: prd('PRD00000127'), basePrice: 81, unit: 'piece', hsnCode: '68053000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Scotch Brite' },
    { customerId: nexusMain._id, productId: prd('PRD00000132'), basePrice: 123, unit: 'piece', hsnCode: '63079090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Safety Mask' },
    { customerId: nexusMain._id, productId: prd('PRD00000197'), basePrice: 738, unit: 'piece', hsnCode: '62113990', gstRate: 5, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Boiler Suit' },
    { customerId: nexusMain._id, productId: prd('PRD00000203'), basePrice: 52, unit: 'pair', hsnCode: '39261090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Hand Gloves Dotted' },
    { customerId: nexusMain._id, productId: prd('PRD00000213'), basePrice: 281, unit: 'piece', hsnCode: '65119090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Safety Helmet' },
    { customerId: nexusMain._id, productId: prd('PRD00000246'), basePrice: 54, unit: 'piece', hsnCode: '68042290', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Bosch Cutting Wheel' },
    { customerId: nexusMain._id, productId: prd('PRD00000279'), basePrice: 15, unit: 'piece', hsnCode: '68052000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for Emery Paper' },
    { customerId: nexusMain._id, productId: prd('PRD00000313'), basePrice: 42, unit: 'roll', hsnCode: '39199090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Delhi rate for PVC Electric Tape' },
  ]);

  console.log(`💳 Client Rate Cards — Nexus HQ (Delhi): ${clientRateCardsNexusHQ.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS — Nexus Indore Branch (20 products)
  // ══════════════════════════════════════════════════════════════════════════

  const clientRateCardsNexusIndore = await ClientRateCard.create([
    { customerId: nexusIndore._id, productId: prd('PRD00000023'), basePrice: 141, unit: 'pack', hsnCode: '48181090', gstRate: 12, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Indore rate for Toilet Roll' },
    { customerId: nexusIndore._id, productId: prd('PRD00000039'), basePrice: 109, unit: 'piece', hsnCode: '34022090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Indore rate for Lizol 500ml' },
    { customerId: nexusIndore._id, productId: prd('PRD00000096'), basePrice: 28, unit: 'piece', hsnCode: '34029090', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Indore rate for Generic Urinal Screen' },
    { customerId: nexusIndore._id, productId: prd('PRD00000110'), basePrice: 96, unit: 'piece', hsnCode: '96039000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Indore rate for Wiper 21inch' },
    { customerId: nexusIndore._id, productId: prd('PRD00000279'), basePrice: 14, unit: 'piece', hsnCode: '68052000', gstRate: 18, validFrom: rcValidFrom, validTo: rcValidTo, isActive: true, notes: 'Nexus Indore rate for Emery Paper' },
  ]);

  console.log(`💳 Client Rate Cards — Nexus Indore: ${clientRateCardsNexusIndore.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR — Sharma Suppliers (linked to Pranshu's Company)
  // ══════════════════════════════════════════════════════════════════════════

  const sharmaSuppliersVendor = await Vendor.create({
    companyName: 'Sharma Suppliers',
    vendorHandle: 'sharma-suppliers',
    brandName: 'Sharma Products',
    gstin: '27AABCR5055K1Z0',
    pan: 'AQUPA9866R',
    msmeNumber: 'UDYAM-MH-01-0012345',
    distributorBrands: ['Sharma Products', 'Generic'],
    contactPerson: {
      name: 'Akshay Sharma',
      email: 'vendor2@pranshu.com',
      phone: '8567567674'
    },
    secondaryContact: {
      phone: '6234523452'
    },
    address: {
      addressLine1: '401, Vaibhav Nagar',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400069',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: '401, Vaibhav Nagar',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400069',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Sharma Industrial Supplies',
      accountNumber: '911010026558',
      ifscCode: 'HDFC0005678',
      bankName: 'HDFC Bank',
      branch: 'Powai',
      accountType: 'current'
    },
    categories: categories.map(c => c._id),
    serviceablePincodes: [],
    serviceableCities: [],
    serviceableStates: [],
    leadTimeDays: 7,
    paymentTerms: 'net_30',
    creditDays: 15,
    preferredDeliveryDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: null,
    isActive: true
  });

  // Vendor Mapping — all categories, all-India
  await VendorMapping.create({
    vendorId: sharmaSuppliersVendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 5, isActive: true })),
    serviceableLocations: {
      allIndia: true,
      pincodes: [],
      cities: [],
      states: []
    },
    capacity: {
      maxOrdersPerDay: 50,
      maxOrderValuePerDay: 1000000,
      currentOrdersToday: 0,
      currentValueToday: 0
    },
    pricingTier: 'standard',
    minimumOrderValue: 0,
    leadTimeDays: 7,
    isActive: true
  });

  // Vendor User — Sharma Suppliers (with credentials set)
  await User.create({
    email: 'vendor2@pranshu.com',
    username: 'tradenxt-ven-00000001',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Akshay',
    lastName: 'Sharma',
    phone: '8567567674',
    role: 'vendor',
    userType: 'vendor',
    vendorId: sharmaSuppliersVendor._id,
    vendorClientId: null,
    isActive: true
  });

  console.log(`🏭 Vendor: ${sharmaSuppliersVendor.companyName} (${sharmaSuppliersVendor.vendorCode})`);
  console.log(`   TradeNXT-managed | All categories | All-India service`);
  console.log(`   Credentials set (password123)`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR 2 — Gupta Office Solutions (linked to Pranshu's Company)
  // ══════════════════════════════════════════════════════════════════════════

  const guptaOfficeVendor = await Vendor.create({
    companyName: 'Gupta Office Solutions',
    vendorHandle: 'gupta-office',
    brandName: 'GOS Enterprises',
    gstin: '23AAFCG7821M1Z3',
    pan: 'AAFCG7821M',
    msmeNumber: 'UDYAM-MP-02-0023456',
    distributorBrands: ['GOS Enterprises', 'Generic'],
    contactPerson: {
      name: 'Rajesh Gupta',
      email: 'rajesh@guptaoffice.in',
      phone: '9425067891',
      designation: 'Managing Director'
    },
    secondaryContact: {
      name: 'Sunita Gupta',
      email: 'sunita@guptaoffice.in',
      phone: '9425067892',
      designation: 'Operations Head'
    },
    address: {
      addressLine1: '78, Sapna Sangeeta Road',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      landmark: 'Near Sapna Sangeeta Mall',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: '12, Industrial Area, Pithampur',
      city: 'Dhar',
      state: 'Madhya Pradesh',
      pincode: '454775',
      landmark: 'Opposite AKVN Office',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Gupta Office Solutions Pvt Ltd',
      accountNumber: '50200045678901',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branch: 'Sapna Sangeeta Indore',
      accountType: 'current'
    },
    categories: categories.map(c => c._id),
    serviceablePincodes: [],
    serviceableCities: ['Indore', 'Bhopal', 'Ujjain', 'Dewas'],
    serviceableStates: ['Madhya Pradesh', 'Rajasthan'],
    leadTimeDays: 5,
    paymentTerms: 'net_30',
    creditDays: 30,
    preferredDeliveryDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: null,
    isActive: true
  });

  await VendorMapping.create({
    vendorId: guptaOfficeVendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 5, isActive: true })),
    serviceableLocations: {
      allIndia: true,
      pincodes: [],
      cities: [],
      states: []
    },
    capacity: {
      maxOrdersPerDay: 30,
      maxOrderValuePerDay: 500000,
      currentOrdersToday: 0,
      currentValueToday: 0
    },
    pricingTier: 'competitive',
    minimumOrderValue: 0,
    leadTimeDays: 5,
    isActive: true
  });

  await User.create({
    email: 'rajesh@guptaoffice.in',
    username: 'tradenxt-ven-00000002',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Rajesh',
    lastName: 'Gupta',
    phone: '9425067891',
    role: 'vendor',
    userType: 'vendor',
    vendorId: guptaOfficeVendor._id,
    vendorClientId: null,
    isActive: true
  });

  console.log(`🏭 Vendor: ${guptaOfficeVendor.companyName} (${guptaOfficeVendor.vendorCode})`);
  console.log(`   TradeNXT-managed | 5 categories | MP + Rajasthan`);
  console.log(`   Credentials set (password123)`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR 3 — Capital Facilities Services (linked to Nexus Trading Co.)
  // ══════════════════════════════════════════════════════════════════════════

  const capitalFacilitiesVendor = await Vendor.create({
    companyName: 'Capital Facilities Services',
    vendorHandle: 'capital-facilities',
    brandName: 'CapFac',
    gstin: '07AABCC9012N1Z6',
    pan: 'AABCC9012N',
    msmeNumber: 'UDYAM-DL-03-0034567',
    distributorBrands: ['CapFac', 'Generic'],
    contactPerson: {
      name: 'Manish Tandon',
      email: 'manish@capitalfacilities.co.in',
      phone: '9810456723',
      designation: 'Director'
    },
    secondaryContact: {
      name: 'Pooja Bhatt',
      email: 'pooja@capitalfacilities.co.in',
      phone: '9810456724',
      designation: 'Supply Chain Manager'
    },
    address: {
      addressLine1: '214, Okhla Industrial Estate Phase-III',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110020',
      landmark: 'Near Govindpuri Metro Station',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: 'Plot 45, Sector 63',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      landmark: 'Near Fortis Hospital',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Capital Facilities Services LLP',
      accountNumber: '917020043567812',
      ifscCode: 'UTIB0002345',
      bankName: 'Axis Bank',
      branch: 'Okhla Phase III New Delhi',
      accountType: 'current'
    },
    categories: categories.map(c => c._id),
    serviceablePincodes: [],
    serviceableCities: ['New Delhi', 'Noida', 'Gurgaon', 'Faridabad', 'Ghaziabad'],
    serviceableStates: ['Delhi', 'Uttar Pradesh', 'Haryana'],
    leadTimeDays: 4,
    paymentTerms: 'net_30',
    creditDays: 45,
    preferredDeliveryDays: ['Mon', 'Wed', 'Fri'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: null,
    isActive: true
  });

  await VendorMapping.create({
    vendorId: capitalFacilitiesVendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 5, isActive: true })),
    serviceableLocations: {
      allIndia: true,
      pincodes: [],
      cities: [],
      states: []
    },
    capacity: {
      maxOrdersPerDay: 40,
      maxOrderValuePerDay: 800000,
      currentOrdersToday: 0,
      currentValueToday: 0
    },
    pricingTier: 'standard',
    minimumOrderValue: 0,
    leadTimeDays: 4,
    isActive: true
  });

  await User.create({
    email: 'manish@capitalfacilities.co.in',
    username: 'tradenxt-ven-00000003',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Manish',
    lastName: 'Tandon',
    phone: '9810456723',
    role: 'vendor',
    userType: 'vendor',
    vendorId: capitalFacilitiesVendor._id,
    vendorClientId: null,
    isActive: true
  });

  console.log(`🏭 Vendor: ${capitalFacilitiesVendor.companyName} (${capitalFacilitiesVendor.vendorCode})`);
  console.log(`   TradeNXT-managed | 6 categories | NCR region`);
  console.log(`   Credentials set (password123)`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR RATE CARDS — Sharma Suppliers (20 products, below base price)
  // ══════════════════════════════════════════════════════════════════════════

  const vendorRateCardsSharma = await VendorRateCard.create([
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000011'), basePrice: 980, unit: 'can', hsnCode: '34022090', gstRate: 18, moq: 1, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Taski R1' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000016'), basePrice: 590, unit: 'can', hsnCode: '34022090', gstRate: 18, moq: 1, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Taski R6' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000017'), basePrice: 500, unit: 'can', hsnCode: '34022090', gstRate: 18, moq: 1, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Taski R7' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000023'), basePrice: 112, unit: 'pack', hsnCode: '48181090', gstRate: 12, moq: 5, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Toilet Roll' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000034'), basePrice: 162, unit: 'piece', hsnCode: '34022090', gstRate: 18, moq: 10, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Harpic 500ml' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000039'), basePrice: 84, unit: 'piece', hsnCode: '34022090', gstRate: 18, moq: 10, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Lizol 500ml' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000043'), basePrice: 25, unit: 'piece', hsnCode: '33074900', gstRate: 18, moq: 20, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Odonil 50gm Cube' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000066'), basePrice: 52, unit: 'piece', hsnCode: '34013000', gstRate: 18, moq: 12, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Dettol Pump 200ml' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000074'), basePrice: 50, unit: 'can', hsnCode: '38089400', gstRate: 18, moq: 5, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Generic White Phenyl 5 Ltr' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000096'), basePrice: 20, unit: 'piece', hsnCode: '34029090', gstRate: 18, moq: 50, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Generic Urinal Screen' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000104'), basePrice: 46, unit: 'piece', hsnCode: '96031000', gstRate: 5, moq: 10, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Soft Broom Steel Pipe 300gm' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000110'), basePrice: 72, unit: 'piece', hsnCode: '96039000', gstRate: 18, moq: 5, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Wiper 21inch' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000127'), basePrice: 58, unit: 'piece', hsnCode: '68053000', gstRate: 18, moq: 10, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Scotch Brite' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000132'), basePrice: 92, unit: 'piece', hsnCode: '63079090', gstRate: 18, moq: 10, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Safety Mask' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000197'), basePrice: 560, unit: 'piece', hsnCode: '62113990', gstRate: 5, moq: 5, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Boiler Suit' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000203'), basePrice: 38, unit: 'pair', hsnCode: '39261090', gstRate: 18, moq: 20, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Hand Gloves Dotted' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000213'), basePrice: 215, unit: 'piece', hsnCode: '65119090', gstRate: 18, moq: 5, leadTimeDays: 7, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Safety Helmet' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000246'), basePrice: 38, unit: 'piece', hsnCode: '68042290', gstRate: 18, moq: 20, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Bosch Cutting Wheel' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000279'), basePrice: 10, unit: 'piece', hsnCode: '68052000', gstRate: 18, moq: 50, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for Emery Paper' },
    { vendorId: sharmaSuppliersVendor._id, productId: prd('PRD00000313'), basePrice: 28, unit: 'roll', hsnCode: '39199090', gstRate: 18, moq: 20, leadTimeDays: 5, validFrom: rcValidFrom, validTo: rcValidTo, status: 'active', notes: 'Sharma rate for PVC Electric Tape' },
  ]);

  console.log(`💳 Vendor Rate Cards — Sharma Suppliers: ${vendorRateCardsSharma.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // ESCROW WALLETS (5)
  // ══════════════════════════════════════════════════════════════════════════

  // Escrow Wallet for TradeNXT Platform (HQ)
  await EscrowWallet.create({
    ownerType: 'platform',
    ownerId: null,
    ownerRef: null,
    ownerName: 'TradeNXT Platform',
    branchId: null,
    balance: 1250000,
    holdAmount: 0,
    isActive: true,
    bankAccounts: []
  });

  // Escrow Wallet for Sharma Suppliers vendor
  await EscrowWallet.create({
    ownerType: 'vendor',
    ownerId: sharmaSuppliersVendor._id,
    ownerRef: 'Vendor',
    ownerName: 'Akshay',
    balance: 187450,
    holdAmount: 0,
    isActive: true,
    bankAccounts: [{
      accountName: 'Sharma Industrial Supplies',
      accountNumber: '911010026558',
      ifscCode: 'HDFC0005678',
      bankName: 'HDFC Bank',
      branch: 'Powai',
      accountType: 'current',
      isPrimary: true,
      isVerified: false
    }]
  });

  // Escrow Wallets for Pranshu's Company - one per entity (HQ + 5 branches)
  await EscrowWallet.create([
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (HQ)", branchId: null, balance: 234750, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Mumbai)", branchId: pranshuMumbai._id, balance: 162300, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Hyderabad)", branchId: pranshuHyderabad._id, balance: 198600, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Chennai)", branchId: pranshuChennai._id, balance: 143250, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Bengaluru)", branchId: pranshuBengaluru._id, balance: 217800, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Kolkata)", branchId: pranshuKolkata._id, balance: 125500, holdAmount: 0, isActive: true, bankAccounts: [] },
  ]);

  // Escrow Wallets for Nexus Trading Co. - one per entity (HQ + branch)
  await EscrowWallet.create([
    { ownerType: 'client', ownerId: nexusMain._id, ownerRef: 'Customer', ownerName: 'Nexus Trading Co. (HQ)', branchId: null, balance: 245000, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: nexusMain._id, ownerRef: 'Customer', ownerName: 'Nexus Trading Co. (Indore)', branchId: nexusIndore._id, balance: 178900, holdAmount: 0, isActive: true, bankAccounts: [] }
  ]);

  // Escrow Wallet for Gupta Office Solutions vendor
  await EscrowWallet.create({
    ownerType: 'vendor',
    ownerId: guptaOfficeVendor._id,
    ownerRef: 'Vendor',
    ownerName: 'Rajesh',
    balance: 213400,
    holdAmount: 0,
    isActive: true,
    bankAccounts: [{
      accountName: 'Gupta Office Solutions Pvt Ltd',
      accountNumber: '50200045678901',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branch: 'Sapna Sangeeta Indore',
      accountType: 'current',
      isPrimary: true,
      isVerified: false
    }]
  });

  // ══════════════════════════════════════════════════════════════════════════
  // INVOICE SETTINGS — one per customer/branch (no vendor link)
  // ══════════════════════════════════════════════════════════════════════════

  await InvoiceSetting.create([
    { customerId: pranshuMain._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: pranshuMumbai._id, paymentTerms: 'Immediate', isActive: true },
    { customerId: pranshuHyderabad._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: pranshuChennai._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: pranshuBengaluru._id, paymentTerms: 'Net 15', isActive: true },
    { customerId: pranshuKolkata._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: nexusMain._id, paymentTerms: 'Net 45', isActive: true },
    { customerId: nexusIndore._id, paymentTerms: 'Net 30', isActive: true }
  ]);

  console.log('📋 Invoice Settings: 8 (one per customer/branch)');

  // Escrow Wallet for Capital Facilities Services vendor
  await EscrowWallet.create({
    ownerType: 'vendor',
    ownerId: capitalFacilitiesVendor._id,
    ownerRef: 'Vendor',
    ownerName: 'Manish',
    balance: 156750,
    holdAmount: 0,
    isActive: true,
    bankAccounts: [{
      accountName: 'Capital Facilities Services LLP',
      accountNumber: '917020043567812',
      ifscCode: 'UTIB0002345',
      bankName: 'Axis Bank',
      branch: 'Okhla Phase III New Delhi',
      accountType: 'current',
      isPrimary: true,
      isVerified: false
    }]
  });

  console.log('Escrow Wallets: 12 (1 platform + 3 vendors + 6 Pranshu + 2 Nexus)');

  // ══════════════════════════════════════════════════════════════════════════
  // BUDGETS (3)
  // ══════════════════════════════════════════════════════════════════════════

  // Budget for Hyderabad branch (monthly, 12 lakh)
  await Budget.create({ customerId: pranshuMain._id, branchId: pranshuHyderabad._id, budgetType: 'branch', parentBudgetId: null, allocatedAmount: 1200000, usedAmount: 0, availableAmount: 1200000, period: 'monthly', startDate: new Date('2026-07-08T00:00:00.000Z'), endDate: new Date('2026-08-07T00:00:00.000Z'), allocatedBy: userByEmail('central@pranshu.com'), isActive: true, metadata: { notes: '', restrictions: [], autoRenew: false } });

  // Budget for Mumbai branch (yearly, 7 lakh)
  await Budget.create({ customerId: pranshuMain._id, branchId: pranshuMumbai._id, budgetType: 'branch', parentBudgetId: null, allocatedAmount: 700000, usedAmount: 0, availableAmount: 700000, period: 'yearly', startDate: new Date('2026-07-08T00:00:00.000Z'), endDate: new Date('2027-07-08T00:00:00.000Z'), allocatedBy: userByEmail('central@pranshu.com'), isActive: true, metadata: { notes: '', restrictions: [], autoRenew: false } });

  // Budget for Chennai branch (quarterly, 5 lakh)
  await Budget.create({ customerId: pranshuMain._id, branchId: pranshuChennai._id, budgetType: 'branch', parentBudgetId: null, allocatedAmount: 500000, usedAmount: 0, availableAmount: 500000, period: 'quarterly', startDate: new Date('2026-07-08T00:00:00.000Z'), endDate: new Date('2026-10-06T00:00:00.000Z'), allocatedBy: userByEmail('central@pranshu.com'), isActive: true, metadata: { notes: '', restrictions: [], autoRenew: false } });

  // Budget for Bengaluru branch (monthly, 6 lakh)
  await Budget.create({ customerId: pranshuMain._id, branchId: pranshuBengaluru._id, budgetType: 'branch', parentBudgetId: null, allocatedAmount: 600000, usedAmount: 0, availableAmount: 600000, period: 'monthly', startDate: new Date('2026-07-08T00:00:00.000Z'), endDate: new Date('2026-08-07T00:00:00.000Z'), allocatedBy: userByEmail('central@pranshu.com'), isActive: true, metadata: { notes: '', restrictions: [], autoRenew: false } });

  // Budget for Kolkata branch (quarterly, 4.5 lakh)
  await Budget.create({ customerId: pranshuMain._id, branchId: pranshuKolkata._id, budgetType: 'branch', parentBudgetId: null, allocatedAmount: 450000, usedAmount: 0, availableAmount: 450000, period: 'quarterly', startDate: new Date('2026-07-08T00:00:00.000Z'), endDate: new Date('2026-10-06T00:00:00.000Z'), allocatedBy: userByEmail('central@pranshu.com'), isActive: true, metadata: { notes: '', restrictions: [], autoRenew: false } });

  // Budget for HQ main (quarterly, 7 lakh)
  await Budget.create({ customerId: pranshuMain._id, branchId: null, budgetType: 'main', parentBudgetId: null, allocatedAmount: 700000, usedAmount: 0, availableAmount: 700000, period: 'quarterly', startDate: new Date('2026-07-08T00:00:00.000Z'), endDate: new Date('2026-10-06T00:00:00.000Z'), allocatedBy: userByEmail('central@pranshu.com'), isActive: true, metadata: { notes: '', restrictions: [], autoRenew: false } });

  console.log('📊 Budgets: 6 (HQ + 5 branches)');

  // ══════════════════════════════════════════════════════════════════════════
  // CATEGORY MARGINS, ITEM MARGIN OVERRIDES
  // ══════════════════════════════════════════════════════════════════════════

  const CategoryMargin = require('../src/models/CategoryMargin');
  const ItemMarginOverride = require('../src/models/ItemMarginOverride');

  await CategoryMargin.deleteMany({});
  await ItemMarginOverride.deleteMany({});

  const adminId0 = (await User.findOne({ role: 'super_admin' }))._id;

  await CategoryMargin.create([
    { categoryId: categories.find(c => c.categoryId === 'EP-00000013')._id, categoryName: 'Electrical Products', marginMin: 8, marginMax: 15, marginDefault: 10, floorMin: 3, isActive: true, updatedBy: adminId0 },
    { categoryId: categories.find(c => c.categoryId === 'HP-00000005')._id, categoryName: 'Hand Wash & Phenyls', marginMin: 8, marginMax: 15, marginDefault: 10, floorMin: 3, isActive: true, updatedBy: adminId0 },
    { categoryId: categories.find(c => c.categoryId === 'SF-00000021')._id, categoryName: 'Safety Equipment', marginMin: 8, marginMax: 15, marginDefault: 15, floorMin: 3, isActive: true, updatedBy: adminId0 },
    { categoryId: categories.find(c => c.categoryId === 'CH-00000001')._id, categoryName: 'Chemicals', marginMin: 5, marginMax: 20, marginDefault: 12, floorMin: 3, isActive: true, updatedBy: adminId0 },
    { categoryId: categories.find(c => c.categoryId === 'PT-00000001')._id, categoryName: 'Power Tools', marginMin: 10, marginMax: 25, marginDefault: 18, floorMin: 5, isActive: true, updatedBy: adminId0 },
  ]);

  const prodBySku = (sku) => products.find(p => p.sku === sku);

  await ItemMarginOverride.create([
    { productId: prodBySku('PRD00000261')._id, overrideMargin: 20, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000341')._id, overrideMargin: 17, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000262')._id, overrideMargin: 30, skipMrpCap: true, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000296')._id, overrideMargin: 100, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000011')._id, overrideMargin: 22, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000043')._id, overrideMargin: 18, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000074')._id, overrideMargin: 12, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000104')._id, overrideMargin: 8, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000127')._id, overrideMargin: 25, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000149')._id, overrideMargin: 15, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000163')._id, overrideMargin: 20, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000175')._id, overrideMargin: 10, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000197')._id, overrideMargin: 14, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000213')._id, overrideMargin: 18, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000225')._id, overrideMargin: 22, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000247')._id, overrideMargin: 28, skipMrpCap: true, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000275')._id, overrideMargin: 16, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000309')._id, overrideMargin: 12, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000325')._id, overrideMargin: 10, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000334')._id, overrideMargin: 35, skipMrpCap: true, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000023')._id, overrideMargin: 9, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000057')._id, overrideMargin: 20, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000183')._id, overrideMargin: 22, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
    { productId: prodBySku('PRD00000352')._id, overrideMargin: 19, skipMrpCap: false, reason: '', isActive: true, setBy: adminId0 },
  ]);

  console.log('📊 CategoryMargins: 5 | ItemMarginOverrides: 24');

  // ══════════════════════════════════════════════════════════════════════════
  // HELPERS for order seeding
  // ══════════════════════════════════════════════════════════════════════════

  const Order = require('../src/models/Order');
  const Invoice = require('../src/models/Invoice');
  const DeliveryChallan = require('../src/models/DeliveryChallan');
  const ClientPayment = require('../src/models/ClientPayment');
  const VendorOrder = require('../src/models/VendorOrder');
  const VendorPayment = require('../src/models/VendorPayment');
  const WalletTransaction = require('../src/models/WalletTransaction');

  await Order.deleteMany({});
  await Invoice.deleteMany({});
  await DeliveryChallan.deleteMany({});
  await ClientPayment.deleteMany({});
  await VendorOrder.deleteMany({});
  await VendorPayment.deleteMany({});
  await WalletTransaction.deleteMany({});

  // Mirrors autoInvoiceService.js TERMS_DAYS — keep in sync if payment terms change
  const TERMS_DAYS = { 'Net 15': 15, 'Net 30': 30, 'Net 45': 45, 'Net 60': 60, 'Immediate': 0 };
  // Returns a random Date between two dates
  const rndDate = (from, to) => new Date(from.getTime() + Math.random() * (to.getTime() - from.getTime()));
  const JAN1 = new Date('2026-01-01T08:00:00.000Z');
  const TODAY = new Date('2026-07-20T18:00:00.000Z');

  const MarginEngine = require('../src/services/marginEngine');

  // Build order line items + totals from product list, applying margin engine for display price
  const buildItems = async (lines) => {
    let subtotal = 0, totalDiscount = 0, taxableAmount = 0, gstTotal = 0, grandTotal = 0;
    const items = [];
    for (const { prod, qty } of lines) {
      const vendorPrice = prod.pricing.basePrice;
      const mrResult = await MarginEngine.calculate(prod._id, vendorPrice);
      // Use displayPrice if margin engine returns one, else fall back to basePrice
      const unitPrice = (!mrResult.suppressed && mrResult.displayPrice) ? mrResult.displayPrice : vendorPrice;
      const discAmt = 0;
      const taxable = parseFloat((unitPrice * qty).toFixed(2));
      const gstAmt = parseFloat((taxable * prod.pricing.gstRate / 100).toFixed(2));
      const total = parseFloat((taxable + gstAmt).toFixed(2));
      subtotal += taxable;
      taxableAmount += taxable;
      gstTotal += gstAmt;
      grandTotal += total;
      items.push({
        productId: prod._id, sku: prod.sku, name: prod.name,
        quantity: qty, unitPrice, discountPercent: 0, discountAmount: discAmt,
        taxableAmount: taxable, gstRate: prod.pricing.gstRate, gstAmount: gstAmt, totalAmount: total
      });
    }
    return { items, totals: { subtotal: parseFloat(subtotal.toFixed(2)), totalDiscount, taxableAmount: parseFloat(taxableAmount.toFixed(2)), gstTotal: parseFloat(gstTotal.toFixed(2)), grandTotal: parseFloat(grandTotal.toFixed(2)) } };
  };

  // Product shorthand
  const p = (sku) => products.find(x => x.sku === sku);

  // Consolidated invoice upsert (mirrors autoInvoiceService logic)
  const consolidatedMap = {}; // key: gstin|fallback -> invoiceDoc
  const upsertConsolidated = async ({ hqId, branchId, billingEntity, paymentTerms, cycleDays, orderDoc, singleInvoiceDoc, items, totals, placedDate, adminId }) => {
    const gstin = billingEntity?.gstin || billingEntity?.gstNumber || null;
    const key = branchId ? `${branchId}` : `${hqId}-hq`;

    const billingAddress = billingEntity?.billToAddress?.addressLine1 ? {
      branchName: billingEntity.companyName || '',
      addressLine1: billingEntity.billToAddress.addressLine1 || '',
      addressLine2: billingEntity.billToAddress.addressLine2 || '',
      city: billingEntity.billToAddress.city || '',
      state: billingEntity.billToAddress.state || '',
      pincode: billingEntity.billToAddress.pincode || '',
      country: 'India',
      gstin: billingEntity.gstin || billingEntity.gstNumber || '',
      gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
    } : {};

    // Immediate: always a fresh consolidated invoice per order, dueDate = deliveryDate
    if (paymentTerms === 'Immediate') {
      const consolidated = await Invoice.create({
        invoiceType: 'consolidated', customerId: hqId, branchId: branchId || null,
        orderIds: [orderDoc._id], invoiceDate: placedDate, dueDate: placedDate,
        amount: totals.grandTotal, paymentTerms, items: [...items],
        totals: { ...totals }, billingPeriod: { startDate: placedDate, endDate: placedDate },
        generatedBy: adminId, status: 'sent', billingAddress,
        notes: `Consolidated invoice · 1 order (immediate)`
      });
      // Sync single invoice dueDate to consolidated
      await Invoice.updateOne({ _id: singleInvoiceDoc._id }, { dueDate: consolidated.dueDate });
      return;
    }

    // Net terms: merge into open cycle or start a new one
    let existing = consolidatedMap[key];
    // Expire the in-memory reference if the cycle's dueDate has passed
    if (existing && new Date(existing.dueDate) <= placedDate) {
      existing = null;
      delete consolidatedMap[key];
    }

    if (existing) {
      // Guard: don't add the same order twice
      const alreadyLinked = existing.orderIds.some(id => id.toString() === orderDoc._id.toString());
      if (!alreadyLinked) {
        existing.items.push(...items);
        existing.orderIds.push(orderDoc._id);
        existing.amount = parseFloat((existing.amount + totals.grandTotal).toFixed(2));
        existing.totals.subtotal = parseFloat((existing.totals.subtotal + totals.subtotal).toFixed(2));
        existing.totals.totalDiscount = parseFloat((existing.totals.totalDiscount + totals.totalDiscount).toFixed(2));
        existing.totals.taxableAmount = parseFloat((existing.totals.taxableAmount + totals.taxableAmount).toFixed(2));
        existing.totals.gstTotal = parseFloat((existing.totals.gstTotal + totals.gstTotal).toFixed(2));
        existing.totals.grandTotal = parseFloat((existing.totals.grandTotal + totals.grandTotal).toFixed(2));
        existing.notes = `Consolidated invoice · ${existing.orderIds.length} orders`;
        await existing.save();
      }
      // Sync single invoice dueDate to the consolidated cycle's dueDate
      await Invoice.updateOne({ _id: singleInvoiceDoc._id }, { dueDate: existing.dueDate });
    } else {
      const dueDate = new Date(placedDate);
      dueDate.setDate(dueDate.getDate() + cycleDays);
      const inv = await Invoice.create({
        invoiceType: 'consolidated', customerId: hqId, branchId: branchId || null,
        orderIds: [orderDoc._id], invoiceDate: placedDate, dueDate,
        amount: totals.grandTotal, paymentTerms, items: [...items],
        totals: { ...totals }, billingPeriod: { startDate: placedDate, endDate: dueDate },
        generatedBy: adminId, status: 'sent', billingAddress,
        notes: `Consolidated invoice · 1 order`
      });
      consolidatedMap[key] = inv;
      // Sync single invoice dueDate to this new cycle's dueDate
      await Invoice.updateOne({ _id: singleInvoiceDoc._id }, { dueDate: inv.dueDate });
    }
  };

  // Full order creation helper
  const createOrder = async ({ num, placedByEmail, custId, branchId, hqId, billingEntity, vendor, lines, orderDate, paymentTerms }) => {
    const placedBy = userByEmail(placedByEmail);
    const adminId = userByEmail('admin@tradenxt.com');
    const { items, totals } = await buildItems(lines);
    const cycleDays = TERMS_DAYS[paymentTerms] ?? 30;
    const deliveryDate = new Date(orderDate);
    deliveryDate.setDate(deliveryDate.getDate() + vendor.leadTimeDays);

    // Billing + shipping address snapshot from billingEntity
    const ba = billingEntity.billToAddress || {};
    const billingAddress = { addressLine1: ba.addressLine1 || '', addressLine2: ba.addressLine2 || '', city: ba.city || '', state: ba.state || '', pincode: ba.pincode || '', country: 'India' };
    const shippingAddress = { ...billingAddress };

    // 1. Order
    const order = await Order.create({
      orderType: 'catalogue',
      customerId: custId,
      branchId: branchId || null,
      placedBy,
      items,
      totals,
      billingAddress,
      shippingAddress,
      branchGstin: billingEntity.gstin || billingEntity.gstNumber || '',
      gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || '',
      status: 'delivered',
      budgetDeducted: true,
      approvalStatus: 'approved',
      approvedBy: adminId,
      approvedAt: orderDate,
      requiresApproval: false,
      assignedVendorId: vendor._id,
      assignedVendorName: vendor.companyName,
      vendors: [{ vendorId: vendor._id, vendorName: vendor.companyName, assignedItems: items.map(i => i.productId), status: 'delivered', expectedDelivery: deliveryDate }],
      routingStatus: 'assigned',
      invoiceStatus: 'not_generated',
      createdAt: orderDate,
      updatedAt: deliveryDate,
      timeline: [
        { status: 'approved', timestamp: orderDate, updatedBy: adminId, comments: 'Order approved' },
        { status: 'processing', timestamp: new Date(orderDate.getTime() + 86400000), updatedBy: adminId, comments: 'Processing' },
        { status: 'shipped', timestamp: new Date(orderDate.getTime() + 86400000 * 3), updatedBy: adminId, comments: 'Shipped' },
        { status: 'delivered', timestamp: deliveryDate, updatedBy: adminId, comments: 'Delivered' }
      ]
    });

    // 2. Delivery Challan
    const challan = await DeliveryChallan.create({
      orderId: order._id,
      challanDate: deliveryDate,
      challanType: 'Sale',
      deliverTo: {
        branchName: billingEntity.companyName || billingEntity.branchName || '',
        addressLine1: ba.addressLine1 || '',
        addressLine2: ba.addressLine2 || '',
        city: ba.city || '',
        state: ba.state || '',
        pincode: ba.pincode || '',
        country: 'India',
        gstin: billingEntity.gstin || billingEntity.gstNumber || '',
        gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
      },
      placeOfSupply: ba.state || '',
      items: items.map((it, i) => ({ srNo: i + 1, itemName: it.name, hsnCode: '', quantity: it.quantity, unit: 'pcs' })),
      totalItemsCount: items.length,
      branchId: branchId || null,
      generatedBy: adminId,
      status: 'generated',
      invoiceStatus: 'uninvoiced'
    });

    // 3. Single Invoice (client-facing)
    const dueDate = new Date(deliveryDate);
    dueDate.setDate(dueDate.getDate() + cycleDays);
    const invoice = await Invoice.create({
      invoiceType: 'single',
      orderId: order._id,
      customerId: custId,
      branchId: branchId || null,
      invoiceDate: deliveryDate,
      dueDate,
      amount: totals.grandTotal,
      paymentTerms,
      items: items.map(it => ({ ...it, challanNumber: challan.challanNumber })),
      totals,
      billingAddress: {
        branchName: billingEntity.companyName || '',
        addressLine1: ba.addressLine1 || '',
        addressLine2: ba.addressLine2 || '',
        city: ba.city || '',
        state: ba.state || '',
        pincode: ba.pincode || '',
        country: 'India',
        gstin: billingEntity.gstin || billingEntity.gstNumber || '',
        gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
      },
      shippingAddress,
      generatedBy: adminId,
      status: 'sent',
      deliveryChallanNumber: challan.challanNumber,
      notes: `Invoice for order ${order.orderNumber}`
    });

    // 4. Update order + challan with invoice ref
    await Order.findByIdAndUpdate(order._id, { invoiceId: invoice._id, invoiceStatus: 'generated' });
    await DeliveryChallan.findByIdAndUpdate(challan._id, { invoiceStatus: 'invoiced', invoiceId: invoice._id, invoicedAt: deliveryDate });

    // 5. Consolidated invoice upsert (all terms — Immediate gets own per-order invoice)
    await upsertConsolidated({
      hqId, branchId, billingEntity, paymentTerms, cycleDays,
      orderDoc: order, singleInvoiceDoc: invoice, items: items.map(it => ({ ...it, challanNumber: challan.challanNumber })),
      totals, placedDate: deliveryDate, adminId
    });

    // 6. ClientPayment — generated per consolidated invoice after all orders seeded (see post-seed pass below)
    // vendorPrice for vendor-side docs = sum of product base prices
    const vendorPrice = parseFloat(items.reduce((s, it) => {
      const prod = products.find(p => p._id.toString() === it.productId.toString());
      return s + (prod?.pricing?.basePrice || it.unitPrice) * it.quantity;
    }, 0).toFixed(2));
    const marginApplied = parseFloat((totals.taxableAmount - vendorPrice).toFixed(2));

    // ── VENDOR-SIDE DOCUMENTS ──────────────────────────────────────────────

    // 7. VendorOrder (Purchase Order sent to vendor)
    const vendorOrder = await VendorOrder.create({
      orderId: order._id,
      vendorId: vendor._id,
      items: items.map(it => ({
        productId: it.productId,
        productName: it.name,
        sku: it.sku,
        quantity: it.quantity,
        unit: 'pcs',
        unitPrice: parseFloat((it.unitPrice * 0.85).toFixed(2)),
        totalPrice: parseFloat((it.unitPrice * 0.85 * it.quantity).toFixed(2))
      })),
      totalAmount: vendorPrice,
      vendorStatus: 'delivered',
      assignedAt: orderDate,
      acknowledgedAt: new Date(orderDate.getTime() + 30 * 60 * 1000),
      acceptedAt: new Date(orderDate.getTime() + 60 * 60 * 1000),
      expectedDeliveryDate: deliveryDate,
      actualDeliveryDate: deliveryDate,
      tatDays: vendor.leadTimeDays,
      slaStatus: 'on_time',
      deliveryAddress: {
        branchName: billingEntity.companyName || '',
        addressLine1: ba.addressLine1 || '',
        addressLine2: ba.addressLine2 || '',
        city: ba.city || '',
        state: ba.state || '',
        pincode: ba.pincode || '',
        country: 'India'
      },
      performanceMetrics: { acknowledgmentTime: 30, acceptanceTime: 60, fulfillmentTime: vendor.leadTimeDays, onTimeDelivery: true },
      isActive: true
    });

    // 8. Vendor Invoice (visible on vendor portal)
    const vendorInvoiceDue = new Date(deliveryDate);
    vendorInvoiceDue.setDate(vendorInvoiceDue.getDate() + (vendor.creditDays || 30));
    const vendorInvoice = await Invoice.create({
      invoiceType: 'single',
      isVendorInvoice: true,
      vendorId: vendor._id,
      vendorOrderId: vendorOrder._id,
      orderId: order._id,
      invoiceDate: deliveryDate,
      dueDate: vendorInvoiceDue,
      amount: vendorPrice,
      paymentTerms: 'Net 30',
      items: items.map(it => ({
        productId: it.productId,
        sku: it.sku,
        name: it.name,
        quantity: it.quantity,
        unitPrice: parseFloat((it.unitPrice * 0.85).toFixed(2)),
        discountAmount: 0,
        taxableAmount: parseFloat((it.unitPrice * 0.85 * it.quantity).toFixed(2)),
        gstRate: it.gstRate,
        gstAmount: parseFloat((it.unitPrice * 0.85 * it.quantity * it.gstRate / 100).toFixed(2)),
        totalAmount: parseFloat((it.unitPrice * 0.85 * it.quantity * (1 + it.gstRate / 100)).toFixed(2)),
        challanNumber: challan.challanNumber
      })),
      totals: {
        subtotal: vendorPrice,
        totalDiscount: 0,
        taxableAmount: vendorPrice,
        gstTotal: parseFloat((vendorPrice * 0.18).toFixed(2)),
        grandTotal: parseFloat((vendorPrice * 1.18).toFixed(2))
      },
      billingAddress: {
        branchName: vendor.companyName,
        addressLine1: vendor.address?.addressLine1 || '',
        city: vendor.address?.city || '',
        state: vendor.address?.state || '',
        pincode: vendor.address?.pincode || '',
        country: 'India',
        gstin: vendor.gstin || ''
      },
      generatedBy: adminId,
      status: 'sent',
      deliveryChallanNumber: challan.challanNumber,
      notes: `Vendor invoice for order ${order.orderNumber}`
    });

    // 9. VendorPayment (settlement — payable, not yet settled)
    const settlementDate = new Date(deliveryDate);
    settlementDate.setDate(settlementDate.getDate() + (vendor.creditDays || 30));
    const vendorPayment = await VendorPayment.create({
      orderId: order._id,
      vendorId: vendor._id,
      vendorOrderId: vendorOrder._id,
      vendorPrice,
      platformFeePercent: 2,
      platformFeeAmount: parseFloat((vendorPrice * 0.02).toFixed(2)),
      netPayable: parseFloat((vendorPrice * 0.98).toFixed(2)),
      gstOnFee: parseFloat((vendorPrice * 0.02 * 0.18).toFixed(2)),
      status: 'delivery_confirmed',
      settlementDate,
      notes: `Payable for vendor order ${vendorOrder.vendorOrderNumber}`
    });

    // 10. WalletTransaction — hold on vendor escrow wallet (pending settlement)
    const vendorWallet = await EscrowWallet.findOne({ ownerId: vendor._id, ownerType: 'vendor' });
    if (vendorWallet) {
      const netPayable = parseFloat((vendorPrice * 0.98).toFixed(2));
      vendorWallet.holdAmount = parseFloat((vendorWallet.holdAmount + netPayable).toFixed(2));
      await vendorWallet.save();
      await WalletTransaction.create({
        walletId: vendorWallet._id,
        type: 'hold',
        amount: netPayable,
        balanceAfter: vendorWallet.balance,
        description: `Payable held for order ${order.orderNumber} — ${vendor.companyName}`,
        referenceType: 'vendor_settlement',
        referenceId: order._id,
        approvalStatus: 'pending',
        paymentMode: 'bank_transfer',
        initiatedBy: adminId
      });
    }

    return order;
  };


  // ══════════════════════════════════════════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════════════

  // Order 1 — Pranshu HQ central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000121'), qty: 2 }, { prod: p('PRD00000343'), qty: 8 }, { prod: p('PRD00000267'), qty: 5 }, { prod: p('PRD00000297'), qty: 1 }],
    orderDate: rndDate(new Date('2026-01-03T08:00:00Z'), new Date('2026-01-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 2 — Nexus HQ central admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000009'), qty: 4 }, { prod: p('PRD00000187'), qty: 5 }, { prod: p('PRD00000296'), qty: 3 }, { prod: p('PRD00000038'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-05T08:00:00Z'), new Date('2026-01-12T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 3 — Mumbai branch admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000125'), qty: 8 }, { prod: p('PRD00000037'), qty: 6 }, { prod: p('PRD00000214'), qty: 7 }, { prod: p('PRD00000053'), qty: 7 }],
    orderDate: rndDate(new Date('2026-01-07T08:00:00Z'), new Date('2026-01-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 4 — Nexus Indore central admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000074'), qty: 9 }, { prod: p('PRD00000126'), qty: 4 }, { prod: p('PRD00000352'), qty: 6 }, { prod: p('PRD00000080'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-08T08:00:00Z'), new Date('2026-01-15T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 5 — Hyderabad central admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000003'), qty: 1 }, { prod: p('PRD00000286'), qty: 1 }, { prod: p('PRD00000219'), qty: 3 }, { prod: p('PRD00000132'), qty: 7 }],
    orderDate: rndDate(new Date('2026-01-10T08:00:00Z'), new Date('2026-01-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 1-5 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 6–10  (Jan–Feb 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 6 — Nexus HQ branch admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000007'), qty: 5 }, { prod: p('PRD00000076'), qty: 4 }, { prod: p('PRD00000168'), qty: 8 }, { prod: p('PRD00000116'), qty: 8 }],
    orderDate: rndDate(new Date('2026-01-12T08:00:00Z'), new Date('2026-01-19T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 7 — Pranshu HQ branch admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000167'), qty: 8 }, { prod: p('PRD00000101'), qty: 8 }, { prod: p('PRD00000320'), qty: 2 }, { prod: p('PRD00000014'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-13T08:00:00Z'), new Date('2026-01-20T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 8 — Mumbai central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000013'), qty: 5 }, { prod: p('PRD00000227'), qty: 2 }, { prod: p('PRD00000339'), qty: 1 }, { prod: p('PRD00000046'), qty: 7 }],
    orderDate: rndDate(new Date('2026-01-15T08:00:00Z'), new Date('2026-01-22T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 9 — Nexus Indore branch admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000015'), qty: 8 }, { prod: p('PRD00000077'), qty: 9 }, { prod: p('PRD00000185'), qty: 3 }, { prod: p('PRD00000019'), qty: 2 }],
    orderDate: rndDate(new Date('2026-01-17T08:00:00Z'), new Date('2026-01-24T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 10 — Hyderabad branch admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000257'), qty: 2 }, { prod: p('PRD00000122'), qty: 9 }, { prod: p('PRD00000340'), qty: 2 }, { prod: p('PRD00000084'), qty: 5 }],
    orderDate: rndDate(new Date('2026-01-20T08:00:00Z'), new Date('2026-01-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 6-10 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 11–15  (Feb 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 11 — Pranshu HQ central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000211'), qty: 7 }, { prod: p('PRD00000105'), qty: 6 }, { prod: p('PRD00000017'), qty: 8 }, { prod: p('PRD00000222'), qty: 8 }],
    orderDate: rndDate(new Date('2026-02-02T08:00:00Z'), new Date('2026-02-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 12 — Nexus HQ central admin · Capital Facilities · Feb
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000083'), qty: 5 }, { prod: p('PRD00000280'), qty: 4 }, { prod: p('PRD00000255'), qty: 7 }, { prod: p('PRD00000332'), qty: 7 }],
    orderDate: rndDate(new Date('2026-02-04T08:00:00Z'), new Date('2026-02-11T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 13 — Mumbai branch admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000119'), qty: 4 }, { prod: p('PRD00000349'), qty: 7 }, { prod: p('PRD00000075'), qty: 9 }, { prod: p('PRD00000321'), qty: 6 }],
    orderDate: rndDate(new Date('2026-02-06T08:00:00Z'), new Date('2026-02-13T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 14 — Nexus Indore central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000097'), qty: 8 }, { prod: p('PRD00000232'), qty: 1 }, { prod: p('PRD00000206'), qty: 8 }, { prod: p('PRD00000112'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-10T08:00:00Z'), new Date('2026-02-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 15 — Hyderabad branch admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000033'), qty: 4 }, { prod: p('PRD00000098'), qty: 3 }, { prod: p('PRD00000235'), qty: 5 }, { prod: p('PRD00000054'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-12T08:00:00Z'), new Date('2026-02-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 11-15 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 16–20  (Feb–Mar 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 16 — Pranshu HQ branch admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000027'), qty: 5 }, { prod: p('PRD00000243'), qty: 7 }, { prod: p('PRD00000192'), qty: 3 }, { prod: p('PRD00000276'), qty: 5 }],
    orderDate: rndDate(new Date('2026-02-16T08:00:00Z'), new Date('2026-02-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 17 — Mumbai central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000045'), qty: 7 }, { prod: p('PRD00000181'), qty: 3 }, { prod: p('PRD00000287'), qty: 5 }, { prod: p('PRD00000115'), qty: 6 }],
    orderDate: rndDate(new Date('2026-02-18T08:00:00Z'), new Date('2026-02-25T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 18 — Nexus HQ branch admin · Capital Facilities · Feb
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000270'), qty: 9 }, { prod: p('PRD00000258'), qty: 5 }, { prod: p('PRD00000060'), qty: 9 }, { prod: p('PRD00000322'), qty: 3 }],
    orderDate: rndDate(new Date('2026-02-20T08:00:00Z'), new Date('2026-02-27T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 19 — Hyderabad central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000182'), qty: 9 }, { prod: p('PRD00000198'), qty: 8 }, { prod: p('PRD00000035'), qty: 6 }, { prod: p('PRD00000237'), qty: 7 }],
    orderDate: rndDate(new Date('2026-03-01T08:00:00Z'), new Date('2026-03-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 20 — Nexus Indore branch admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000047'), qty: 9 }, { prod: p('PRD00000189'), qty: 9 }, { prod: p('PRD00000120'), qty: 8 }, { prod: p('PRD00000224'), qty: 1 }],
    orderDate: rndDate(new Date('2026-03-03T08:00:00Z'), new Date('2026-03-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 16-20 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 21–25  (Mar 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 21 — Pranshu HQ central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000051'), qty: 3 }, { prod: p('PRD00000001'), qty: 7 }, { prod: p('PRD00000253'), qty: 4 }, { prod: p('PRD00000294'), qty: 5 }],
    orderDate: rndDate(new Date('2026-03-05T08:00:00Z'), new Date('2026-03-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 22 — Mumbai central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000039'), qty: 5 }, { prod: p('PRD00000143'), qty: 5 }, { prod: p('PRD00000293'), qty: 2 }, { prod: p('PRD00000350'), qty: 2 }],
    orderDate: rndDate(new Date('2026-03-07T08:00:00Z'), new Date('2026-03-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 23 — Nexus HQ central admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000117'), qty: 7 }, { prod: p('PRD00000337'), qty: 9 }, { prod: p('PRD00000154'), qty: 7 }, { prod: p('PRD00000188'), qty: 7 }],
    orderDate: rndDate(new Date('2026-03-10T08:00:00Z'), new Date('2026-03-17T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 24 — Hyderabad branch admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000103'), qty: 4 }, { prod: p('PRD00000242'), qty: 5 }, { prod: p('PRD00000336'), qty: 5 }, { prod: p('PRD00000146'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-12T08:00:00Z'), new Date('2026-03-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 25 — Nexus Indore central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000031'), qty: 5 }, { prod: p('PRD00000043'), qty: 8 }, { prod: p('PRD00000261'), qty: 7 }, { prod: p('PRD00000114'), qty: 9 }],
    orderDate: rndDate(new Date('2026-03-14T08:00:00Z'), new Date('2026-03-21T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 21-25 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 26–30  (Mar–Apr 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 26 — Pranshu HQ branch admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000335'), qty: 1 }, { prod: p('PRD00000165'), qty: 8 }, { prod: p('PRD00000006'), qty: 4 }, { prod: p('PRD00000278'), qty: 1 }],
    orderDate: rndDate(new Date('2026-03-18T08:00:00Z'), new Date('2026-03-25T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 27 — Nexus HQ branch admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000241'), qty: 7 }, { prod: p('PRD00000174'), qty: 6 }, { prod: p('PRD00000195'), qty: 1 }, { prod: p('PRD00000204'), qty: 7 }],
    orderDate: rndDate(new Date('2026-03-20T08:00:00Z'), new Date('2026-03-27T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 28 — Mumbai branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000311'), qty: 4 }, { prod: p('PRD00000266'), qty: 2 }, { prod: p('PRD00000140'), qty: 8 }, { prod: p('PRD00000136'), qty: 9 }],
    orderDate: rndDate(new Date('2026-04-01T08:00:00Z'), new Date('2026-04-08T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 29 — Hyderabad central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000065'), qty: 6 }, { prod: p('PRD00000263'), qty: 4 }, { prod: p('PRD00000324'), qty: 5 }, { prod: p('PRD00000004'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-03T08:00:00Z'), new Date('2026-04-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 30 — Nexus Indore branch admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000161'), qty: 9 }, { prod: p('PRD00000100'), qty: 9 }, { prod: p('PRD00000040'), qty: 8 }, { prod: p('PRD00000048'), qty: 2 }],
    orderDate: rndDate(new Date('2026-04-05T08:00:00Z'), new Date('2026-04-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 26-30 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 31–35  (Apr 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 31 — Pranshu HQ central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000131'), qty: 7 }, { prod: p('PRD00000025'), qty: 2 }, { prod: p('PRD00000231'), qty: 2 }, { prod: p('PRD00000135'), qty: 8 }],
    orderDate: rndDate(new Date('2026-04-07T08:00:00Z'), new Date('2026-04-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 32 — Mumbai central admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000317'), qty: 7 }, { prod: p('PRD00000314'), qty: 1 }, { prod: p('PRD00000066'), qty: 7 }, { prod: p('PRD00000072'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-09T08:00:00Z'), new Date('2026-04-16T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 33 — Nexus HQ central admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000149'), qty: 4 }, { prod: p('PRD00000079'), qty: 7 }, { prod: p('PRD00000109'), qty: 1 }, { prod: p('PRD00000088'), qty: 7 }],
    orderDate: rndDate(new Date('2026-04-11T08:00:00Z'), new Date('2026-04-18T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 34 — Hyderabad central admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000334'), qty: 4 }, { prod: p('PRD00000016'), qty: 8 }, { prod: p('PRD00000170'), qty: 4 }, { prod: p('PRD00000124'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-14T08:00:00Z'), new Date('2026-04-21T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 35 — Nexus Indore central admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000071'), qty: 1 }, { prod: p('PRD00000092'), qty: 3 }, { prod: p('PRD00000052'), qty: 4 }, { prod: p('PRD00000041'), qty: 4 }],
    orderDate: rndDate(new Date('2026-04-16T08:00:00Z'), new Date('2026-04-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 31-35 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 36–40  (Apr–May 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 36 — Pranshu HQ branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000312'), qty: 1 }, { prod: p('PRD00000285'), qty: 7 }, { prod: p('PRD00000305'), qty: 9 }, { prod: p('PRD00000162'), qty: 9 }],
    orderDate: rndDate(new Date('2026-04-20T08:00:00Z'), new Date('2026-04-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 37 — Mumbai branch admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000209'), qty: 9 }, { prod: p('PRD00000061'), qty: 3 }, { prod: p('PRD00000086'), qty: 9 }, { prod: p('PRD00000147'), qty: 7 }],
    orderDate: rndDate(new Date('2026-04-22T08:00:00Z'), new Date('2026-04-29T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 38 — Nexus HQ central admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000193'), qty: 1 }, { prod: p('PRD00000300'), qty: 5 }, { prod: p('PRD00000230'), qty: 5 }, { prod: p('PRD00000034'), qty: 7 }],
    orderDate: rndDate(new Date('2026-05-02T08:00:00Z'), new Date('2026-05-09T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 39 — Hyderabad branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000303'), qty: 2 }, { prod: p('PRD00000044'), qty: 5 }, { prod: p('PRD00000093'), qty: 9 }, { prod: p('PRD00000208'), qty: 2 }],
    orderDate: rndDate(new Date('2026-05-05T08:00:00Z'), new Date('2026-05-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 40 — Nexus Indore branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000057'), qty: 4 }, { prod: p('PRD00000223'), qty: 4 }, { prod: p('PRD00000288'), qty: 5 }, { prod: p('PRD00000328'), qty: 5 }],
    orderDate: rndDate(new Date('2026-05-07T08:00:00Z'), new Date('2026-05-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 36-40 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 41–45  (May 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 41 — Pranshu HQ central admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000264'), qty: 4 }, { prod: p('PRD00000247'), qty: 8 }, { prod: p('PRD00000166'), qty: 5 }, { prod: p('PRD00000113'), qty: 7 }],
    orderDate: rndDate(new Date('2026-05-10T08:00:00Z'), new Date('2026-05-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 42 — Mumbai central admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000291'), qty: 5 }, { prod: p('PRD00000153'), qty: 7 }, { prod: p('PRD00000184'), qty: 4 }, { prod: p('PRD00000190'), qty: 7 }],
    orderDate: rndDate(new Date('2026-05-12T08:00:00Z'), new Date('2026-05-19T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 43 — Nexus HQ branch admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000197'), qty: 9 }, { prod: p('PRD00000234'), qty: 2 }, { prod: p('PRD00000301'), qty: 6 }, { prod: p('PRD00000129'), qty: 4 }],
    orderDate: rndDate(new Date('2026-05-14T08:00:00Z'), new Date('2026-05-21T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 44 — Hyderabad central admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000157'), qty: 3 }, { prod: p('PRD00000216'), qty: 5 }, { prod: p('PRD00000342'), qty: 1 }, { prod: p('PRD00000200'), qty: 7 }],
    orderDate: rndDate(new Date('2026-05-16T08:00:00Z'), new Date('2026-05-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 45 — Nexus Indore central admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000067'), qty: 7 }, { prod: p('PRD00000273'), qty: 2 }, { prod: p('PRD00000099'), qty: 9 }, { prod: p('PRD00000338'), qty: 1 }],
    orderDate: rndDate(new Date('2026-05-18T08:00:00Z'), new Date('2026-05-25T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 41-45 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 46–50  (May–Jun 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 46 — Pranshu HQ branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000069'), qty: 8 }, { prod: p('PRD00000152'), qty: 7 }, { prod: p('PRD00000275'), qty: 3 }, { prod: p('PRD00000064'), qty: 4 }],
    orderDate: rndDate(new Date('2026-05-20T08:00:00Z'), new Date('2026-05-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 47 — Mumbai branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000021'), qty: 2 }, { prod: p('PRD00000310'), qty: 1 }, { prod: p('PRD00000298'), qty: 4 }, { prod: p('PRD00000042'), qty: 5 }],
    orderDate: rndDate(new Date('2026-05-22T08:00:00Z'), new Date('2026-05-29T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 48 — Nexus HQ central admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000055'), qty: 9 }, { prod: p('PRD00000094'), qty: 5 }, { prod: p('PRD00000279'), qty: 2 }, { prod: p('PRD00000202'), qty: 9 }],
    orderDate: rndDate(new Date('2026-05-24T08:00:00Z'), new Date('2026-05-31T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 49 — Hyderabad branch admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000212'), qty: 8 }, { prod: p('PRD00000023'), qty: 6 }, { prod: p('PRD00000271'), qty: 9 }, { prod: p('PRD00000108'), qty: 1 }],
    orderDate: rndDate(new Date('2026-06-01T08:00:00Z'), new Date('2026-06-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 50 — Nexus Indore branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000163'), qty: 7 }, { prod: p('PRD00000173'), qty: 4 }, { prod: p('PRD00000308'), qty: 6 }, { prod: p('PRD00000030'), qty: 3 }],
    orderDate: rndDate(new Date('2026-06-03T08:00:00Z'), new Date('2026-06-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 46-50 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 51–55  (Jun 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 51 — Pranshu HQ central admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000201'), qty: 4 }, { prod: p('PRD00000063'), qty: 6 }, { prod: p('PRD00000333'), qty: 7 }, { prod: p('PRD00000008'), qty: 2 }],
    orderDate: rndDate(new Date('2026-06-05T08:00:00Z'), new Date('2026-06-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 52 — Mumbai central admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000026'), qty: 6 }, { prod: p('PRD00000295'), qty: 7 }, { prod: p('PRD00000210'), qty: 8 }, { prod: p('PRD00000290'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-07T08:00:00Z'), new Date('2026-06-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 53 — Nexus HQ branch admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000318'), qty: 4 }, { prod: p('PRD00000313'), qty: 3 }, { prod: p('PRD00000289'), qty: 2 }],
    orderDate: rndDate(new Date('2026-06-09T08:00:00Z'), new Date('2026-06-16T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 54 — Hyderabad central admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000225'), qty: 1 }, { prod: p('PRD00000325'), qty: 7 }, { prod: p('PRD00000062'), qty: 1 }],
    orderDate: rndDate(new Date('2026-06-11T08:00:00Z'), new Date('2026-06-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 55 — Nexus Indore central admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000073'), qty: 4 }, { prod: p('PRD00000011'), qty: 8 }, { prod: p('PRD00000106'), qty: 1 }],
    orderDate: rndDate(new Date('2026-06-13T08:00:00Z'), new Date('2026-06-20T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 51-55 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 56–60  (Jun 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 56 — Pranshu HQ branch admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000245'), qty: 5 }, { prod: p('PRD00000078'), qty: 1 }, { prod: p('PRD00000326'), qty: 5 }],
    orderDate: rndDate(new Date('2026-06-15T08:00:00Z'), new Date('2026-06-22T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 57 — Mumbai branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000259'), qty: 9 }, { prod: p('PRD00000319'), qty: 7 }, { prod: p('PRD00000029'), qty: 2 }],
    orderDate: rndDate(new Date('2026-06-17T08:00:00Z'), new Date('2026-06-24T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 58 — Nexus HQ central admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000059'), qty: 9 }, { prod: p('PRD00000316'), qty: 1 }, { prod: p('PRD00000118'), qty: 7 }],
    orderDate: rndDate(new Date('2026-06-19T08:00:00Z'), new Date('2026-06-26T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 59 — Hyderabad branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000171'), qty: 6 }, { prod: p('PRD00000265'), qty: 8 }, { prod: p('PRD00000091'), qty: 2 }],
    orderDate: rndDate(new Date('2026-06-21T08:00:00Z'), new Date('2026-06-28T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 60 — Nexus Indore branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000137'), qty: 2 }, { prod: p('PRD00000346'), qty: 3 }, { prod: p('PRD00000102'), qty: 1 }],
    orderDate: rndDate(new Date('2026-06-23T08:00:00Z'), new Date('2026-06-30T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 56-60 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 61–65  (Jun–Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 61 — Pranshu HQ central admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000024'), qty: 6 }, { prod: p('PRD00000186'), qty: 3 }, { prod: p('PRD00000172'), qty: 7 }],
    orderDate: rndDate(new Date('2026-06-25T08:00:00Z'), new Date('2026-07-02T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 62 — Mumbai central admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000244'), qty: 2 }, { prod: p('PRD00000110'), qty: 8 }, { prod: p('PRD00000036'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-01T08:00:00Z'), new Date('2026-07-06T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 63 — Nexus HQ central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000081'), qty: 6 }, { prod: p('PRD00000344'), qty: 2 }, { prod: p('PRD00000205'), qty: 7 }],
    orderDate: rndDate(new Date('2026-07-02T08:00:00Z'), new Date('2026-07-07T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 64 — Hyderabad central admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000128'), qty: 5 }, { prod: p('PRD00000246'), qty: 3 }, { prod: p('PRD00000240'), qty: 3 }],
    orderDate: rndDate(new Date('2026-07-03T08:00:00Z'), new Date('2026-07-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 65 — Nexus Indore central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000169'), qty: 6 }, { prod: p('PRD00000269'), qty: 7 }, { prod: p('PRD00000282'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-04T08:00:00Z'), new Date('2026-07-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 61-65 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 66–70  (Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 66 — Pranshu HQ branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000221'), qty: 9 }, { prod: p('PRD00000315'), qty: 5 }, { prod: p('PRD00000256'), qty: 9 }],
    orderDate: rndDate(new Date('2026-07-05T08:00:00Z'), new Date('2026-07-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 67 — Mumbai branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000049'), qty: 6 }, { prod: p('PRD00000150'), qty: 9 }, { prod: p('PRD00000217'), qty: 1 }],
    orderDate: rndDate(new Date('2026-07-06T08:00:00Z'), new Date('2026-07-11T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 68 — Nexus HQ branch admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000277'), qty: 7 }, { prod: p('PRD00000160'), qty: 2 }, { prod: p('PRD00000302'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-07T08:00:00Z'), new Date('2026-07-12T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 69 — Hyderabad branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000233'), qty: 6 }, { prod: p('PRD00000155'), qty: 9 }, { prod: p('PRD00000159'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-08T08:00:00Z'), new Date('2026-07-13T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 70 — Nexus Indore branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000134'), qty: 6 }, { prod: p('PRD00000104'), qty: 4 }, { prod: p('PRD00000228'), qty: 1 }],
    orderDate: rndDate(new Date('2026-07-09T08:00:00Z'), new Date('2026-07-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 66-70 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 71–75  (Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 71 — Pranshu HQ central admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000251'), qty: 2 }, { prod: p('PRD00000145'), qty: 4 }, { prod: p('PRD00000250'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-10T08:00:00Z'), new Date('2026-07-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 72 — Mumbai central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000272'), qty: 4 }, { prod: p('PRD00000022'), qty: 5 }, { prod: p('PRD00000304'), qty: 7 }],
    orderDate: rndDate(new Date('2026-07-11T08:00:00Z'), new Date('2026-07-15T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 73 — Nexus HQ central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000348'), qty: 6 }, { prod: p('PRD00000347'), qty: 3 }, { prod: p('PRD00000179'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-12T08:00:00Z'), new Date('2026-07-16T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 74 — Hyderabad central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000239'), qty: 7 }, { prod: p('PRD00000002'), qty: 5 }, { prod: p('PRD00000156'), qty: 9 }],
    orderDate: rndDate(new Date('2026-07-13T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 75 — Nexus Indore central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000309'), qty: 7 }, { prod: p('PRD00000141'), qty: 1 }, { prod: p('PRD00000070'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-14T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 71-75 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 76–80  (Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 76 — Pranshu HQ branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000196'), qty: 9 }, { prod: p('PRD00000050'), qty: 2 }, { prod: p('PRD00000130'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-14T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 77 — Mumbai branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000268'), qty: 3 }, { prod: p('PRD00000218'), qty: 1 }, { prod: p('PRD00000158'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-14T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 78 — Nexus HQ branch admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000138'), qty: 6 }, { prod: p('PRD00000199'), qty: 3 }, { prod: p('PRD00000032'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-15T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 79 — Hyderabad branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000123'), qty: 4 }, { prod: p('PRD00000028'), qty: 8 }, { prod: p('PRD00000345'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-15T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 80 — Nexus Indore branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000127'), qty: 7 }, { prod: p('PRD00000284'), qty: 9 }, { prod: p('PRD00000082'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-16T08:00:00Z'), new Date('2026-07-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 76-80 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 81–85  (Feb–Mar 2026 backfill · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 81 — Pranshu HQ central admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000151'), qty: 6 }, { prod: p('PRD00000107'), qty: 8 }, { prod: p('PRD00000331'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-03T08:00:00Z'), new Date('2026-02-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 82 — Mumbai central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000085'), qty: 8 }, { prod: p('PRD00000010'), qty: 3 }, { prod: p('PRD00000252'), qty: 3 }],
    orderDate: rndDate(new Date('2026-02-07T08:00:00Z'), new Date('2026-02-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 83 — Nexus HQ central admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000213'), qty: 6 }, { prod: p('PRD00000180'), qty: 9 }, { prod: p('PRD00000139'), qty: 8 }],
    orderDate: rndDate(new Date('2026-03-02T08:00:00Z'), new Date('2026-03-09T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 84 — Hyderabad central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000175'), qty: 2 }, { prod: p('PRD00000144'), qty: 3 }, { prod: p('PRD00000164'), qty: 2 }],
    orderDate: rndDate(new Date('2026-03-06T08:00:00Z'), new Date('2026-03-13T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 85 — Nexus Indore central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000260'), qty: 4 }, { prod: p('PRD00000089'), qty: 5 }, { prod: p('PRD00000203'), qty: 6 }],
    orderDate: rndDate(new Date('2026-03-09T08:00:00Z'), new Date('2026-03-16T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 81-85 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 86–90  (Apr–May 2026 backfill · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 86 — Pranshu HQ branch admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000178'), qty: 3 }, { prod: p('PRD00000249'), qty: 4 }, { prod: p('PRD00000327'), qty: 4 }],
    orderDate: rndDate(new Date('2026-04-02T08:00:00Z'), new Date('2026-04-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 87 — Mumbai branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000005'), qty: 7 }, { prod: p('PRD00000229'), qty: 5 }, { prod: p('PRD00000012'), qty: 5 }],
    orderDate: rndDate(new Date('2026-04-05T08:00:00Z'), new Date('2026-04-12T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 88 — Nexus HQ branch admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000236'), qty: 1 }, { prod: p('PRD00000220'), qty: 6 }, { prod: p('PRD00000194'), qty: 8 }],
    orderDate: rndDate(new Date('2026-04-08T08:00:00Z'), new Date('2026-04-15T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 89 — Hyderabad branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000323'), qty: 9 }, { prod: p('PRD00000351'), qty: 2 }, { prod: p('PRD00000207'), qty: 1 }],
    orderDate: rndDate(new Date('2026-05-03T08:00:00Z'), new Date('2026-05-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 90 — Nexus Indore branch admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000292'), qty: 1 }, { prod: p('PRD00000215'), qty: 2 }, { prod: p('PRD00000248'), qty: 2 }],
    orderDate: rndDate(new Date('2026-05-06T08:00:00Z'), new Date('2026-05-13T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 86-90 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 91–95  (Jan–Apr 2026 backfill · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 91 — Pranshu HQ central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000068'), qty: 8 }, { prod: p('PRD00000191'), qty: 4 }, { prod: p('PRD00000281'), qty: 7 }],
    orderDate: rndDate(new Date('2026-01-22T08:00:00Z'), new Date('2026-01-29T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 92 — Nexus HQ central admin · Capital Facilities · Feb
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000299'), qty: 7 }, { prod: p('PRD00000096'), qty: 5 }, { prod: p('PRD00000307'), qty: 8 }],
    orderDate: rndDate(new Date('2026-02-23T08:00:00Z'), new Date('2026-03-02T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 93 — Hyderabad central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000177'), qty: 2 }, { prod: p('PRD00000183'), qty: 4 }, { prod: p('PRD00000090'), qty: 5 }],
    orderDate: rndDate(new Date('2026-03-20T08:00:00Z'), new Date('2026-03-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 94 — Nexus Indore central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000254'), qty: 9 }, { prod: p('PRD00000148'), qty: 6 }, { prod: p('PRD00000238'), qty: 4 }],
    orderDate: rndDate(new Date('2026-04-17T08:00:00Z'), new Date('2026-04-24T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 95 — Mumbai central admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'central.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000095'), qty: 6 }, { prod: p('PRD00000306'), qty: 3 }, { prod: p('PRD00000176'), qty: 7 }],
    orderDate: rndDate(new Date('2026-04-25T08:00:00Z'), new Date('2026-05-02T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  console.log('Orders 91-95 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 96–100  (May–Jul 2026 · all entities · mixed vendors · FINAL)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 96 — Pranshu HQ branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000111'), qty: 9 }, { prod: p('PRD00000329'), qty: 9 }, { prod: p('PRD00000056'), qty: 5 }],
    orderDate: rndDate(new Date('2026-05-26T08:00:00Z'), new Date('2026-06-02T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 97 — Mumbai branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branch.mumbai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000133'), qty: 2 }, { prod: p('PRD00000087'), qty: 1 }, { prod: p('PRD00000283'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-28T08:00:00Z'), new Date('2026-07-03T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 98 — Nexus HQ branch admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000262'), qty: 6 }, { prod: p('PRD00000142'), qty: 1 }, { prod: p('PRD00000020'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-29T08:00:00Z'), new Date('2026-07-04T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 99 — Hyderabad branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.hyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000330'), qty: 7 }, { prod: p('PRD00000018'), qty: 1 }, { prod: p('PRD00000226'), qty: 1 }],
    orderDate: rndDate(new Date('2026-07-16T08:00:00Z'), new Date('2026-07-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 100 — Nexus Indore central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000341'), qty: 6 }, { prod: p('PRD00000058'), qty: 7 }, { prod: p('PRD00000274'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-17T08:00:00Z'), new Date('2026-07-20T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 96-100 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 101–105  (Jul 2026 · new branches · Chennai, Bengaluru, Kolkata)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 101 — Chennai branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000039'), qty: 5 }, { prod: p('PRD00000132'), qty: 3 }, { prod: p('PRD00000213'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-05T08:00:00Z'), new Date('2026-07-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 102 — Chennai central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000197'), qty: 6 }, { prod: p('PRD00000066'), qty: 4 }, { prod: p('PRD00000104'), qty: 2 }],
    orderDate: rndDate(new Date('2026-07-10T08:00:00Z'), new Date('2026-07-16T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 103 — Bengaluru branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000247'), qty: 2 }, { prod: p('PRD00000203'), qty: 8 }, { prod: p('PRD00000043'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-06T08:00:00Z'), new Date('2026-07-13T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 104 — Bengaluru central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000011'), qty: 3 }, { prod: p('PRD00000212'), qty: 7 }, { prod: p('PRD00000074'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-12T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 105 — Kolkata branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000023'), qty: 10 }, { prod: p('PRD00000110'), qty: 3 }, { prod: p('PRD00000214'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-07T08:00:00Z'), new Date('2026-07-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 101-105 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 106–110  (Jan–Apr 2026 · Chennai central admin · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 106 — Chennai central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000011'), qty: 3 }, { prod: p('PRD00000043'), qty: 6 }, { prod: p('PRD00000096'), qty: 4 }],
    orderDate: rndDate(new Date('2026-01-10T08:00:00Z'), new Date('2026-01-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 107 — Chennai central admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000023'), qty: 8 }, { prod: p('PRD00000110'), qty: 5 }, { prod: p('PRD00000203'), qty: 3 }],
    orderDate: rndDate(new Date('2026-02-05T08:00:00Z'), new Date('2026-02-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 108 — Chennai central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000039'), qty: 4 }, { prod: p('PRD00000074'), qty: 7 }, { prod: p('PRD00000132'), qty: 2 }],
    orderDate: rndDate(new Date('2026-03-01T08:00:00Z'), new Date('2026-03-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 109 — Chennai central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000057'), qty: 5 }, { prod: p('PRD00000114'), qty: 3 }, { prod: p('PRD00000212'), qty: 6 }],
    orderDate: rndDate(new Date('2026-03-22T08:00:00Z'), new Date('2026-03-29T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 110 — Chennai central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000066'), qty: 4 }, { prod: p('PRD00000104'), qty: 5 }, { prod: p('PRD00000198'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-15T08:00:00Z'), new Date('2026-04-22T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 106-110 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 111–115  (May–Jun 2026 · Chennai central admin · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 111 — Chennai central admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000087'), qty: 6 }, { prod: p('PRD00000134'), qty: 4 }, { prod: p('PRD00000213'), qty: 2 }],
    orderDate: rndDate(new Date('2026-05-08T08:00:00Z'), new Date('2026-05-15T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 112 — Chennai central admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'central.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000099'), qty: 3 }, { prod: p('PRD00000143'), qty: 5 }, { prod: p('PRD00000214'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-02T08:00:00Z'), new Date('2026-06-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 113 — Bengaluru central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000013'), qty: 4 }, { prod: p('PRD00000044'), qty: 5 }, { prod: p('PRD00000097'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-12T08:00:00Z'), new Date('2026-01-19T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 114 — Bengaluru central admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000025'), qty: 6 }, { prod: p('PRD00000111'), qty: 4 }, { prod: p('PRD00000204'), qty: 5 }],
    orderDate: rndDate(new Date('2026-02-08T08:00:00Z'), new Date('2026-02-15T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 115 — Bengaluru central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000040'), qty: 3 }, { prod: p('PRD00000075'), qty: 6 }, { prod: p('PRD00000133'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-04T08:00:00Z'), new Date('2026-03-11T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  console.log('Orders 111-115 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 116–120  (Mar–Jun 2026 · Bengaluru central admin · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 116 — Bengaluru central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000058'), qty: 4 }, { prod: p('PRD00000115'), qty: 5 }, { prod: p('PRD00000215'), qty: 2 }],
    orderDate: rndDate(new Date('2026-03-25T08:00:00Z'), new Date('2026-04-01T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 117 — Bengaluru central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000067'), qty: 5 }, { prod: p('PRD00000105'), qty: 4 }, { prod: p('PRD00000199'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-18T08:00:00Z'), new Date('2026-04-25T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 118 — Bengaluru central admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000088'), qty: 3 }, { prod: p('PRD00000135'), qty: 7 }, { prod: p('PRD00000216'), qty: 4 }],
    orderDate: rndDate(new Date('2026-05-11T08:00:00Z'), new Date('2026-05-18T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 119 — Bengaluru central admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'central.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000100'), qty: 5 }, { prod: p('PRD00000144'), qty: 3 }, { prod: p('PRD00000219'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-05T08:00:00Z'), new Date('2026-06-12T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 120 — Kolkata central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000014'), qty: 3 }, { prod: p('PRD00000045'), qty: 5 }, { prod: p('PRD00000098'), qty: 4 }],
    orderDate: rndDate(new Date('2026-01-15T08:00:00Z'), new Date('2026-01-22T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 116-120 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 121–125  (Feb–Apr 2026 · Kolkata central admin · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 121 — Kolkata central admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000027'), qty: 7 }, { prod: p('PRD00000112'), qty: 3 }, { prod: p('PRD00000205'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-10T08:00:00Z'), new Date('2026-02-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 122 — Kolkata central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000041'), qty: 5 }, { prod: p('PRD00000076'), qty: 4 }, { prod: p('PRD00000136'), qty: 3 }],
    orderDate: rndDate(new Date('2026-03-07T08:00:00Z'), new Date('2026-03-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 123 — Kolkata central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000059'), qty: 6 }, { prod: p('PRD00000116'), qty: 4 }, { prod: p('PRD00000217'), qty: 3 }],
    orderDate: rndDate(new Date('2026-03-28T08:00:00Z'), new Date('2026-04-04T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 124 — Kolkata central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000068'), qty: 4 }, { prod: p('PRD00000106'), qty: 6 }, { prod: p('PRD00000200'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-20T08:00:00Z'), new Date('2026-04-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 125 — Kolkata central admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000089'), qty: 5 }, { prod: p('PRD00000137'), qty: 3 }, { prod: p('PRD00000218'), qty: 4 }],
    orderDate: rndDate(new Date('2026-05-14T08:00:00Z'), new Date('2026-05-21T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 121-125 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 126–130  (Jun 2026–Mar 2026 · Kolkata central + Chennai branch)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 126 — Kolkata central admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000101'), qty: 4 }, { prod: p('PRD00000145'), qty: 5 }, { prod: p('PRD00000223'), qty: 3 }],
    orderDate: rndDate(new Date('2026-06-08T08:00:00Z'), new Date('2026-06-15T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 127 — Chennai branch admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000015'), qty: 4 }, { prod: p('PRD00000046'), qty: 6 }, { prod: p('PRD00000102'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-18T08:00:00Z'), new Date('2026-01-25T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 128 — Chennai branch admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000028'), qty: 5 }, { prod: p('PRD00000117'), qty: 4 }, { prod: p('PRD00000206'), qty: 2 }],
    orderDate: rndDate(new Date('2026-02-14T08:00:00Z'), new Date('2026-02-21T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 129 — Chennai branch admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000042'), qty: 3 }, { prod: p('PRD00000077'), qty: 5 }, { prod: p('PRD00000138'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-10T08:00:00Z'), new Date('2026-03-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 130 — Chennai branch admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000060'), qty: 6 }, { prod: p('PRD00000118'), qty: 3 }, { prod: p('PRD00000226'), qty: 5 }],
    orderDate: rndDate(new Date('2026-04-01T08:00:00Z'), new Date('2026-04-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 126-130 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 131–135  (Apr–Jan 2026 · Chennai branch + Bengaluru branch)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 131 — Chennai branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000069'), qty: 4 }, { prod: p('PRD00000107'), qty: 5 }, { prod: p('PRD00000227'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-28T08:00:00Z'), new Date('2026-05-05T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 132 — Chennai branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000090'), qty: 3 }, { prod: p('PRD00000139'), qty: 6 }, { prod: p('PRD00000228'), qty: 4 }],
    orderDate: rndDate(new Date('2026-05-19T08:00:00Z'), new Date('2026-05-26T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 133 — Chennai branch admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'branch.chennai@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuChennai._id, hqId: pranshuMain._id,
    billingEntity: pranshuChennai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000103'), qty: 5 }, { prod: p('PRD00000146'), qty: 3 }, { prod: p('PRD00000229'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-12T08:00:00Z'), new Date('2026-06-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 134 — Bengaluru branch admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000016'), qty: 5 }, { prod: p('PRD00000047'), qty: 4 }, { prod: p('PRD00000103'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-20T08:00:00Z'), new Date('2026-01-27T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 135 — Bengaluru branch admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000029'), qty: 3 }, { prod: p('PRD00000119'), qty: 6 }, { prod: p('PRD00000207'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-17T08:00:00Z'), new Date('2026-02-24T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  console.log('Orders 131-135 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 136–140  (Mar–Jun 2026 · Bengaluru branch admin · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 136 — Bengaluru branch admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000044'), qty: 4 }, { prod: p('PRD00000078'), qty: 5 }, { prod: p('PRD00000140'), qty: 3 }],
    orderDate: rndDate(new Date('2026-03-13T08:00:00Z'), new Date('2026-03-20T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 137 — Bengaluru branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000061'), qty: 5 }, { prod: p('PRD00000120'), qty: 3 }, { prod: p('PRD00000232'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-04T08:00:00Z'), new Date('2026-04-11T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 138 — Bengaluru branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000070'), qty: 3 }, { prod: p('PRD00000108'), qty: 5 }, { prod: p('PRD00000233'), qty: 4 }],
    orderDate: rndDate(new Date('2026-05-01T08:00:00Z'), new Date('2026-05-08T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 139 — Bengaluru branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000091'), qty: 6 }, { prod: p('PRD00000141'), qty: 4 }, { prod: p('PRD00000234'), qty: 3 }],
    orderDate: rndDate(new Date('2026-05-22T08:00:00Z'), new Date('2026-05-29T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  // Order 140 — Bengaluru branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branch.blr@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuBengaluru._id, hqId: pranshuMain._id,
    billingEntity: pranshuBengaluru,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000102'), qty: 4 }, { prod: p('PRD00000146'), qty: 3 }, { prod: p('PRD00000235'), qty: 5 }],
    orderDate: rndDate(new Date('2026-06-15T08:00:00Z'), new Date('2026-06-22T18:00:00Z')),
    paymentTerms: 'Net 15'
  });

  console.log('Orders 136-140 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 141–145  (Jan–Apr 2026 · Kolkata branch admin · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 141 — Kolkata branch admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000017'), qty: 4 }, { prod: p('PRD00000048'), qty: 5 }, { prod: p('PRD00000103'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-22T08:00:00Z'), new Date('2026-01-29T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 142 — Kolkata branch admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000030'), qty: 6 }, { prod: p('PRD00000121'), qty: 3 }, { prod: p('PRD00000208'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-20T08:00:00Z'), new Date('2026-02-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 143 — Kolkata branch admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000045'), qty: 3 }, { prod: p('PRD00000079'), qty: 5 }, { prod: p('PRD00000141'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-16T08:00:00Z'), new Date('2026-03-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 144 — Kolkata branch admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000062'), qty: 5 }, { prod: p('PRD00000122'), qty: 4 }, { prod: p('PRD00000238'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-07T08:00:00Z'), new Date('2026-04-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 145 — Kolkata branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000071'), qty: 4 }, { prod: p('PRD00000109'), qty: 3 }, { prod: p('PRD00000239'), qty: 5 }],
    orderDate: rndDate(new Date('2026-05-04T08:00:00Z'), new Date('2026-05-11T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 141-145 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 146–150  (May–Jul 2026 · Kolkata branch + central admin)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 146 — Kolkata branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000092'), qty: 6 }, { prod: p('PRD00000142'), qty: 4 }, { prod: p('PRD00000240'), qty: 3 }],
    orderDate: rndDate(new Date('2026-05-25T08:00:00Z'), new Date('2026-06-01T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 147 — Kolkata branch admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000103'), qty: 3 }, { prod: p('PRD00000147'), qty: 5 }, { prod: p('PRD00000241'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-18T08:00:00Z'), new Date('2026-06-25T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 148 — Kolkata branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000121'), qty: 5 }, { prod: p('PRD00000152'), qty: 3 }, { prod: p('PRD00000242'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-05T08:00:00Z'), new Date('2026-07-11T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 149 — Kolkata branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branch.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000127'), qty: 4 }, { prod: p('PRD00000160'), qty: 5 }, { prod: p('PRD00000243'), qty: 3 }],
    orderDate: rndDate(new Date('2026-07-16T08:00:00Z'), new Date('2026-07-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 150 — Kolkata central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'central.kol@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuKolkata._id, hqId: pranshuMain._id,
    billingEntity: pranshuKolkata,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000057'), qty: 6 }, { prod: p('PRD00000134'), qty: 2 }, { prod: p('PRD00000198'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-13T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('Orders 146-150 seeded');

  console.log('\n✅ Seed complete!\n');
  console.log(`  Categories: ${await Category.countDocuments()}`);
  console.log(`  Products: ${await Product.countDocuments()}`);
  console.log(`  Customers: ${await Customer.countDocuments()} (2 main + 7 branches)`);
  console.log(`  Users: ${await User.countDocuments()}`);
  console.log(`  Vendors: ${await Vendor.countDocuments()}`);
  console.log(`  Vendor Mappings: ${await VendorMapping.countDocuments()}`);
  console.log(`  Invoice Settings: ${await InvoiceSetting.countDocuments()}`);
  console.log(`  Catalog mappings: ${await CustomerProductCatalog.countDocuments()}`);
  console.log('Escrow Wallets: 12 (1 platform + 3 vendors + 6 Pranshu + 2 Nexus)');
  // ══════════════════════════════════════════════════════════════════════════
  // POST-SEED: Create one ClientPayment per consolidated invoice
  // ══════════════════════════════════════════════════════════════════════════
  // Only create payments for closed cycles — dueDate has passed as of seed date (20 Jul 2026)
  // Open cycles (dueDate in the future) are still accumulating orders; payment generates when cycle closes.
  const SEED_TODAY = new Date();
  const consolidatedInvoices = await Invoice.find({
    invoiceType: 'consolidated',
    isVendorInvoice: { $ne: true },
    dueDate: { $lte: SEED_TODAY }
  });
  for (const ci of consolidatedInvoices) {
    const grandTotal = ci.amount || ci.totals?.grandTotal || 0;
    const taxable = ci.totals?.taxableAmount || ci.totals?.subtotal || 0;
    const gstAmount = ci.totals?.gstTotal || 0;

    // Compute vendor cost from actual product base prices
    let totalVendorCost = 0;
    for (const item of (ci.items || [])) {
      const prod = item.productId ? products.find(p => p._id.toString() === item.productId.toString()) : null;
      const basePrice = prod?.pricing?.basePrice || item.unitPrice || 0;
      totalVendorCost += basePrice * (item.quantity || 1);
    }
    totalVendorCost = parseFloat(totalVendorCost.toFixed(2));

    let vendorPrice, margin;
    if (totalVendorCost > 0 && totalVendorCost <= taxable) {
      vendorPrice = totalVendorCost;
      margin = parseFloat((taxable - vendorPrice).toFixed(2));
    } else {
      // Fallback: no product data or data mismatch
      vendorPrice = parseFloat((taxable * 0.85).toFixed(2));
      margin = parseFloat((taxable * 0.15).toFixed(2));
    }

    await ClientPayment.create({
      consolidatedInvoiceId: ci._id,
      orderIds: ci.orderIds || [],
      customerId: ci.customerId,
      branchId: ci.branchId || null,
      vendorPrice,
      marginApplied: margin,
      tradeNxtPrice: taxable,
      gstAmount,
      totalDue: grandTotal,
      status: 'invoiced',
      dueDate: ci.dueDate,
      notes: `Payment for consolidated invoice ${ci.invoiceNumber}`
    });
  }
  console.log(`✅ ClientPayments created: ${consolidatedInvoices.length} (one per consolidated invoice)`);

  console.log(`  Budgets: ${await Budget.countDocuments()}`);
  console.log(`  Orders: ${await Order.countDocuments()}`);
  console.log(`  Invoices (single client): ${await Invoice.countDocuments({ invoiceType: 'single', isVendorInvoice: { $ne: true } })}`);
  console.log(`  Invoices (consolidated):  ${await Invoice.countDocuments({ invoiceType: 'consolidated' })}`);
  console.log(`  Invoices (vendor):        ${await Invoice.countDocuments({ isVendorInvoice: true })}`);
  console.log(`  Delivery Challans: ${await DeliveryChallan.countDocuments()}`);
  console.log(`  Client Payments:   ${await ClientPayment.countDocuments()}`);
  console.log(`  Vendor Orders (POs): ${await VendorOrder.countDocuments()}`);
  console.log(`  Vendor Payments:     ${await VendorPayment.countDocuments()}`);
  console.log(`  Wallet Transactions: ${await WalletTransaction.countDocuments()}`);
  console.log('\n🔐 All passwords: password123');
  console.log('   Super Admin:        admin@tradenxt.com');
  console.log("   --- Pranshu's Company ---");
  console.log('   Central HQ:         central@pranshu.com');
  console.log('   Branch HQ:          branch@pranshu.com');
  console.log('   Mumbai Central:     central.mumbai@pranshu.com');
  console.log('   Mumbai Branch:      branch.mumbai@pranshu.com');
  console.log('   Hyderabad Central:  central.hyd@pranshu.com');
  console.log('   Hyderabad Branch:   branch.hyd@pranshu.com');






  console.log('   --- Nexus Trading Co. ---');
  console.log('   Central HQ (Delhi): vikram@nexustrading.in');
  console.log('   Branch HQ (Delhi):  anita@nexustrading.in');
  console.log('   Indore Central:     rohit@nexustrading.in');
  console.log('   Indore Branch:      meena@nexustrading.in');
  console.log('   --- Vendors ---');
  console.log('   Sharma Suppliers:          vendor2@pranshu.com (username: tradenxt-ven-00000001)');
  console.log('   Gupta Office Solutions:    rajesh@guptaoffice.in (username: tradenxt-ven-00000002)');
  console.log('   Capital Facilities Svc:    manish@capitalfacilities.co.in (username: tradenxt-ven-00000003)\n');

};

const run = async () => {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  await runSeed();
  await mongoose.disconnect();
};

if (require.main === module) {
  run().catch(e => { console.error('❌', e); process.exit(1); });
}

module.exports = { runSeed };

