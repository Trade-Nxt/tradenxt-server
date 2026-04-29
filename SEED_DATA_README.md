# Database Seeding Guide

## Overview
This seed script populates the TradeNXT database with comprehensive test data including categories, products, companies, branches, and users.

## What Gets Seeded

### 📁 Categories (20)
- **Electronics** (5 categories)
  - Cables & Connectors (HDMI, USB)
  - Sensors (Temperature, Pressure)
  - Controllers (PLCs)

- **Industrial Equipment** (5 categories)
  - Motors (AC, DC)
  - Pumps (Centrifugal, Submersible)
  - Valves (Ball Valves)

- **Safety Equipment** (5 categories)
  - PPE (Helmets, Gloves, Shoes)
  - Fire Safety (Extinguishers, Smoke Detectors)

- **Tools & Hardware** (5 categories)
  - Hand Tools (Wrenches, Screwdrivers)
  - Power Tools (Drills, Grinders)
  - Fasteners (Bolts & Nuts)

### 📦 Products (100)
- 5 products per category
- Realistic pricing (₹100 - ₹10,000)
- Complete specifications
- HSN codes
- Stock status
- Brand information

### 🏢 Companies (5)
1. **TechCorp Industries** (Bangalore)
   - 2 branches (Mumbai, Delhi)
   
2. **Global Manufacturing Ltd** (Pune)
   - 2 branches (Pune Branch 1, Pune Branch 2)
   
3. **Precision Engineering Co** (Chennai)
   - 1 branch (Chennai South)
   
4. **Industrial Solutions Inc** (Hyderabad)
   - 2 branches (Hyderabad East, Hyderabad West)
   
5. **Advanced Systems Pvt Ltd** (Kolkata)
   - 1 branch (Kolkata North)

**Total:** 5 main companies + 8 branches = 13 customer records

### 👥 Users (26)
For each company:
- **2 Central Admins** (can approve orders, manage branches)
- **2 Branch Admins per branch** (can place orders, request budgets)

**Total:** 10 Central Admins + 16 Branch Admins = 26 users

### 💰 Customer Product Catalog
- 50 products with custom pricing per company
- Prices set at 85-100% of base price

### 💳 Client Rate Cards (~105)
- **20 active rate cards per company** (5 companies × 20 = 100)
  - Each with branch-wise price overrides for all branches of that company
  - Every 3rd product has bulk quantity slabs (3-tier or 2-tier discounts)
  - Varied MOQ (1, 3, 5, 10) and lead times (5, 7, 10 days)
  - Client base price set at 80-95% of product base price
  - Branch overrides: first branch gets ~3-5% discount, others get ~1-3% markup
- **3 expired rate cards** (validity ended 30 days ago)
- **2 inactive rate cards** (manually deactivated)

**Testing scenarios:**
- Super Admin (dashboard): Full CRUD on `/client-rate-cards`
- Central Admin (web): Read-only view at `/my-rate-cards` — sees all branch overrides
- Branch Admin (web): Read-only view at `/my-rate-cards` — sees only their effective price

## Running the Seed Script

### Prerequisites
- MongoDB running locally or connection string in `.env`
- Node.js installed

### Command
```bash
npm run seed
```

### What Happens
1. ✅ Connects to MongoDB
2. 🧹 **Cleans entire database** (deletes all existing data)
3. 📁 Creates 20 categories
4. 📦 Creates 100 products
5. 🏢 Creates 5 companies with 8 branches
6. 👥 Creates 26 users (10 central admins + 16 branch admins)
7. 💰 Creates custom pricing for each company

## Login Credentials

### Company 1: TechCorp Industries
**Central Admins:**
- `central1@techcorp.com` / `password123`
- `central2@techcorp.com` / `password123`

**Branch Admins:**
- `branch1.br[code]@techcorp.com` / `password123`
- `branch2.br[code]@techcorp.com` / `password123`
- (Replace `[code]` with actual branch code from database)

### Company 2: Global Manufacturing Ltd
**Central Admins:**
- `central1@globalmanuf.com` / `password123`
- `central2@globalmanuf.com` / `password123`

**Branch Admins:**
- `branch1.br[code]@globalmanuf.com` / `password123`
- `branch2.br[code]@globalmanuf.com` / `password123`

### Company 3: Precision Engineering Co
**Central Admins:**
- `central1@precision.com` / `password123`
- `central2@precision.com` / `password123`

**Branch Admins:**
- `branch1.br[code]@precision.com` / `password123`
- `branch2.br[code]@precision.com` / `password123`

### Company 4: Industrial Solutions Inc
**Central Admins:**
- `central1@indsolutions.com` / `password123`
- `central2@indsolutions.com` / `password123`

**Branch Admins:**
- `branch1.br[code]@indsolutions.com` / `password123`
- `branch2.br[code]@indsolutions.com` / `password123`

### Company 5: Advanced Systems Pvt Ltd
**Central Admins:**
- `central1@advancedsys.com` / `password123`
- `central2@advancedsys.com` / `password123`

**Branch Admins:**
- `branch1.br[code]@advancedsys.com` / `password123`
- `branch2.br[code]@advancedsys.com` / `password123`

## Testing Scenarios

### Test Order Approval Flow
1. **Branch Admin Order (2-level approval):**
   - Login as `branch1.br[code]@techcorp.com`
   - Place an order
   - Login as `central1@techcorp.com` → Approve
   - Login as Super Admin → Final approval

2. **Central Admin Order (1-level approval):**
   - Login as `central1@techcorp.com`
   - Place an order
   - Login as Super Admin → Approve

### Test Price Visibility
1. **Branch Admin (prices hidden):**
   - Login as `branch1.br[code]@techcorp.com`
   - View products → Prices should be hidden

2. **Central Admin (prices visible):**
   - Login as `central1@techcorp.com`
   - View products → Prices should be visible

### Test Branch Management
1. **Central Admin:**
   - Login as `central1@techcorp.com`
   - Access `/branches` → Should work
   - Create new branch → Should work

2. **Branch Admin:**
   - Login as `branch1.br[code]@techcorp.com`
   - Access `/branches` → Should be restricted

## Notes

⚠️ **WARNING:** Running `npm run seed` will **DELETE ALL EXISTING DATA** in your database!

- All passwords are set to `password123` for testing
- Branch codes are auto-generated (format: `BR[timestamp][random]`)
- Custom pricing is randomly set between 85-100% of base price
- All users are active by default
- All products are in stock

## Troubleshooting

### Connection Error
```
❌ MongoDB connection error
```
**Solution:** Check your `MONGODB_URI` in `.env` file

### Duplicate Key Error
```
❌ E11000 duplicate key error
```
**Solution:** The database wasn't cleaned properly. Drop the database manually and run again.

### Missing Model Error
```
❌ Cannot find module '../src/models/...'
```
**Solution:** Ensure all model files exist in `src/models/` directory

## Summary Output
After successful seeding, you'll see:
```
✅ Database seeding completed successfully!

📊 Summary:
   - Categories: 20
   - Products: 100
   - Companies: 5
   - Total Customers (including branches): 13
   - Users: 26
```
