# Branch System Setup Guide

This guide will help you migrate existing data and test the new branch system APIs.

## Prerequisites

- MongoDB running on localhost:27017
- Node.js installed
- Server dependencies installed (`npm install`)

## Step-by-Step Setup

### Step 1: Migrate Existing Data

Run the migration script to update existing customers, users, and orders with branch system fields:

```bash
npm run migrate:branch
```

This will:
- Update all existing customers to `main_admin` type
- Update all existing users to `main_admin` type
- Set permissions for customer admins
- Add approval fields to existing orders

### Step 2: Seed Branch Test Data

Create test branches, users, and budgets:

```bash
npm run seed:branch
```

This will create:
- 1 Main Customer: Acme Corporation
- 1 Main Admin User: admin@acmecorp.com / Admin123!
- 3 Branches:
  - Mumbai Branch (₹500,000 budget)
  - Delhi Branch (₹750,000 budget)
  - Bangalore Branch (₹600,000 budget)
- 3 Branch Users (one per branch): Branch123!

### Step 3: Start the Server

```bash
npm start
# or for development with auto-reload
npm run dev
```

Server should start on http://localhost:5000

### Step 4: Test the APIs

Run the automated API test suite:

```bash
npm run test:branch-api
```

This will test:
1. ✓ Main Admin Login
2. ✓ Get All Branches
3. ✓ Get Branch Details
4. ✓ Get Branch Budget
5. ✓ Get Budget Overview
6. ✓ Branch User Login
7. ✓ Branch User Access Control (should fail)
8. ✓ Branch User View Own Budget
9. ✓ Create New Branch
10. ✓ Get Pending Approval Orders

## Test Credentials

### Main Admin
- **Email:** admin@acmecorp.com
- **Password:** Admin123!
- **Permissions:** Can create branches, approve orders, manage budgets

### Branch Users
- **Mumbai:** raj@acmecorp-mumbai.com / Branch123!
- **Delhi:** priya@acmecorp-delhi.com / Branch123!
- **Bangalore:** amit@acmecorp-bangalore.com / Branch123!
- **Permissions:** Can view products, place orders (requires approval), view own budget

## API Endpoints

### Branch Management (Main Admin Only)

```bash
# Get all branches
GET /api/v1/customers/:customerId/branches

# Get branch details
GET /api/v1/branches/:branchId

# Create branch
POST /api/v1/customers/:customerId/branches

# Update branch
PUT /api/v1/branches/:branchId

# Delete branch
DELETE /api/v1/branches/:branchId

# Create branch user
POST /api/v1/branches/:branchId/users
```

### Order Approval (Main Admin Only)

```bash
# Get pending approval orders
GET /api/v1/orders/pending-approval

# Approve order
PUT /api/v1/orders/:orderId/approve

# Reject order
PUT /api/v1/orders/:orderId/reject
```

### Budget Management

```bash
# Allocate budget to branch (Main Admin)
POST /api/v1/budgets/allocate-branch

# Get main budget overview (Main Admin)
GET /api/v1/budgets/main

# Get all budgets (Main Admin)
GET /api/v1/budgets/overview

# Get branch budget (Main Admin & Branch User)
GET /api/v1/budgets/branch/:branchId

# Update branch budget (Main Admin)
PUT /api/v1/budgets/branch/:branchId
```

### Branch Orders

```bash
# Get branch orders (Main Admin & Branch User)
GET /api/v1/orders/branch/:branchId
```

## Manual Testing with cURL

### Login as Main Admin
```bash
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@acmecorp.com","password":"Admin123!"}'
```

### Get Branches (use token from login)
```bash
curl -X GET http://localhost:5000/api/v1/customers/{customerId}/branches \
  -H "Authorization: Bearer {token}"
```

### Create Branch
```bash
curl -X POST http://localhost:5000/api/v1/customers/{customerId}/branches \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{
    "branchName": "New Branch",
    "contactDetails": {
      "primaryContact": "John Doe",
      "email": "john@branch.com",
      "phone": "1234567890"
    },
    "addresses": {
      "billing": {
        "street": "123 Street",
        "city": "City",
        "state": "State",
        "pincode": "123456",
        "country": "India"
      }
    },
    "initialBudget": 500000
  }'
```

## Troubleshooting

### Migration Issues
- Ensure MongoDB is running
- Check database connection string in .env
- Verify no duplicate data exists

### API Test Failures
- Ensure server is running on port 5000
- Check if migration and seeding completed successfully
- Verify test credentials are correct

### Permission Errors
- Ensure user has correct userType (main_admin or branch_user)
- Check canApproveOrders and canCreateBranches flags
- Verify JWT token is valid and not expired

## Next Steps

After successful setup and testing:
1. Proceed with frontend implementation (Phase 3)
2. Integrate with existing order flow
3. Add email notifications for approvals
4. Implement budget alerts
5. Add audit logging

## Support

For issues or questions, check:
- Server logs in `logs/` directory
- MongoDB collections: customers, users, orders, budgets
- API response error messages
