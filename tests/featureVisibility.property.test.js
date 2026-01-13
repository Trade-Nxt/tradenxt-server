const fc = require('fast-check');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../src/models/User');
const { 
  hidePricingForBranchAdmin, 
  restrictBranchAdminAccess,
  isCentralAdmin,
  isBranchAdmin 
} = require('../src/middleware/auth');
const { USER_ROLES } = require('../src/config/constants');

/**
 * Property-Based Tests for Permission-Based Feature Visibility
 * Feature: role-management-permissions, Property 2: Permission-Based Feature Visibility
 * Validates: Requirements 2.1, 2.2, 2.3
 */

describe('Permission-Based Feature Visibility Properties', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  // Generator for product with pricing
  const productWithPricingArb = fc.record({
    _id: fc.constant(new mongoose.Types.ObjectId().toString()),
    name: fc.string({ minLength: 3, maxLength: 50 }),
    description: fc.string({ minLength: 10, maxLength: 200 }),
    sku: fc.string({ minLength: 5, maxLength: 15 }),
    pricing: fc.record({
      basePrice: fc.float({ min: 10, max: 10000 }),
      gstRate: fc.constantFrom(5, 12, 18, 28),
      discount: fc.float({ min: 0, max: 50 })
    }),
    category: fc.string({ minLength: 3, maxLength: 30 }),
    stock: fc.integer({ min: 0, max: 1000 })
  });

  // Generator for order with pricing details
  const orderWithPricingArb = fc.record({
    _id: fc.constant(new mongoose.Types.ObjectId().toString()),
    orderNumber: fc.string({ minLength: 8, maxLength: 12 }),
    items: fc.array(
      fc.record({
        productId: fc.constant(new mongoose.Types.ObjectId().toString()),
        productName: fc.string({ minLength: 3, maxLength: 30 }),
        quantity: fc.integer({ min: 1, max: 100 }),
        unitPrice: fc.float({ min: 10, max: 1000 }),
        totalAmount: fc.float({ min: 10, max: 100000 }),
        taxableAmount: fc.float({ min: 10, max: 90000 }),
        gstAmount: fc.float({ min: 1, max: 10000 })
      }),
      { minLength: 1, maxLength: 5 }
    ),
    totals: fc.record({
      subtotal: fc.float({ min: 100, max: 100000 }),
      gstTotal: fc.float({ min: 10, max: 20000 }),
      grandTotal: fc.float({ min: 110, max: 120000 })
    }),
    status: fc.constantFrom('pending', 'approved', 'processing', 'shipped')
  });

  /**
   * Property 2.1: Pricing is hidden from branch admins in product responses
   * For any branch admin, product pricing data should be filtered out
   */
  test('Property 2.1: Pricing is hidden from branch admins in product responses', async () => {
    await fc.assert(
      fc.asyncProperty(productWithPricingArb, async (product) => {
        const branchAdmin = {
          _id: new mongoose.Types.ObjectId(),
          role: USER_ROLES.BRANCH_ADMIN,
          userType: 'branch_admin'
        };

        const req = { user: branchAdmin };
        let responseData = null;
        const res = {
          json: function(data) {
            responseData = data;
          }
        };
        const next = jest.fn();

        hidePricingForBranchAdmin(req, res, next);
        expect(next).toHaveBeenCalled();

        res.json({ product });

        expect(responseData.product.pricing).toBeUndefined();
        expect(responseData.product.name).toBe(product.name);
        expect(responseData.product.sku).toBe(product.sku);
      }),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.2: Pricing is hidden from branch admins in product list responses
   * For any branch admin, all products in a list should have pricing filtered
   */
  test('Property 2.2: Pricing is hidden from branch admins in product list responses', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(productWithPricingArb, { minLength: 1, maxLength: 10 }),
        async (products) => {
          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin'
          };

          const req = { user: branchAdmin };
          let responseData = null;
          const res = {
            json: function(data) {
              responseData = data;
            }
          };
          const next = jest.fn();

          hidePricingForBranchAdmin(req, res, next);
          res.json({ products });

          expect(responseData.products.length).toBe(products.length);
          responseData.products.forEach((product, index) => {
            expect(product.pricing).toBeUndefined();
            expect(product.name).toBe(products[index].name);
          });
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.3: Order pricing details are hidden from branch admins
   * For any branch admin, order item prices and totals should be filtered
   */
  test('Property 2.3: Order pricing details are hidden from branch admins', async () => {
    await fc.assert(
      fc.asyncProperty(orderWithPricingArb, async (order) => {
        const branchAdmin = {
          _id: new mongoose.Types.ObjectId(),
          role: USER_ROLES.BRANCH_ADMIN,
          userType: 'branch_admin'
        };

        const req = { user: branchAdmin };
        let responseData = null;
        const res = {
          json: function(data) {
            responseData = data;
          }
        };
        const next = jest.fn();

        hidePricingForBranchAdmin(req, res, next);
        res.json({ order });

        // Totals should be removed
        expect(responseData.order.totals).toBeUndefined();
        
        // Item pricing should be removed
        responseData.order.items.forEach(item => {
          expect(item.unitPrice).toBeUndefined();
          expect(item.totalAmount).toBeUndefined();
          expect(item.taxableAmount).toBeUndefined();
          expect(item.gstAmount).toBeUndefined();
          // Product name and quantity should remain
          expect(item.productName).toBeDefined();
          expect(item.quantity).toBeDefined();
        });
      }),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.4: Central admins can see all pricing data
   * For any central admin, pricing data should not be filtered
   */
  test('Property 2.4: Central admins can see all pricing data', async () => {
    await fc.assert(
      fc.asyncProperty(productWithPricingArb, async (product) => {
        const centralAdmin = {
          _id: new mongoose.Types.ObjectId(),
          role: USER_ROLES.CENTRAL_ADMIN,
          userType: 'central_admin'
        };

        const req = { user: centralAdmin };
        let responseData = null;
        const res = {
          json: function(data) {
            responseData = data;
          }
        };
        const next = jest.fn();

        hidePricingForBranchAdmin(req, res, next);
        res.json({ product });

        // Pricing should be preserved for central admin
        expect(responseData.product.pricing).toBeDefined();
        expect(responseData.product.pricing.basePrice).toBe(product.pricing.basePrice);
      }),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.5: Super admins can see all pricing data
   * For any super admin, pricing data should not be filtered
   */
  test('Property 2.5: Super admins can see all pricing data', async () => {
    await fc.assert(
      fc.asyncProperty(productWithPricingArb, async (product) => {
        const superAdmin = {
          _id: new mongoose.Types.ObjectId(),
          role: USER_ROLES.SUPER_ADMIN,
          userType: 'super_admin'
        };

        const req = { user: superAdmin };
        let responseData = null;
        const res = {
          json: function(data) {
            responseData = data;
          }
        };
        const next = jest.fn();

        hidePricingForBranchAdmin(req, res, next);
        res.json({ product });

        expect(responseData.product.pricing).toBeDefined();
      }),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.6: Branch admins are blocked from user management
   * For any branch admin, user management endpoints should return 403
   */
  test('Property 2.6: Branch admins are blocked from user management', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 })
        }),
        async (userData) => {
          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin'
          };

          const req = { user: branchAdmin };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          restrictBranchAdminAccess(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(res.json).toHaveBeenCalledWith({
            error: 'Access denied. This feature is not available for Branch Admins.'
          });
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.7: Central admins can access user management
   * For any central admin, user management should be allowed
   */
  test('Property 2.7: Central admins can access user management', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 })
        }),
        async (userData) => {
          const centralAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.CENTRAL_ADMIN,
            userType: 'central_admin'
          };

          const req = { user: centralAdmin };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          restrictBranchAdminAccess(req, res, next);

          expect(next).toHaveBeenCalled();
          expect(res.status).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.8: isCentralAdmin middleware correctly identifies central admins
   * For any user, isCentralAdmin should correctly validate userType
   */
  test('Property 2.8: isCentralAdmin middleware correctly identifies central admins', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('central_admin', 'branch_admin', 'super_admin'),
        async (userType) => {
          const user = {
            _id: new mongoose.Types.ObjectId(),
            userType: userType
          };

          const req = { user };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          isCentralAdmin(req, res, next);

          if (userType === 'central_admin') {
            expect(next).toHaveBeenCalled();
            expect(res.status).not.toHaveBeenCalled();
          } else {
            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.9: isBranchAdmin middleware correctly identifies branch admins
   * For any user, isBranchAdmin should correctly validate userType
   */
  test('Property 2.9: isBranchAdmin middleware correctly identifies branch admins', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('central_admin', 'branch_admin', 'super_admin'),
        async (userType) => {
          const user = {
            _id: new mongoose.Types.ObjectId(),
            userType: userType
          };

          const req = { user };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          isBranchAdmin(req, res, next);

          if (userType === 'branch_admin') {
            expect(next).toHaveBeenCalled();
            expect(res.status).not.toHaveBeenCalled();
          } else {
            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 2.10: Non-pricing product data is preserved for branch admins
   * For any branch admin, non-pricing product fields should remain intact
   */
  test('Property 2.10: Non-pricing product data is preserved for branch admins', async () => {
    await fc.assert(
      fc.asyncProperty(productWithPricingArb, async (product) => {
        const branchAdmin = {
          _id: new mongoose.Types.ObjectId(),
          role: USER_ROLES.BRANCH_ADMIN,
          userType: 'branch_admin'
        };

        const req = { user: branchAdmin };
        let responseData = null;
        const res = {
          json: function(data) {
            responseData = data;
          }
        };
        const next = jest.fn();

        hidePricingForBranchAdmin(req, res, next);
        res.json({ product });

        // Non-pricing fields should be preserved
        expect(responseData.product.name).toBe(product.name);
        expect(responseData.product.description).toBe(product.description);
        expect(responseData.product.sku).toBe(product.sku);
        expect(responseData.product.category).toBe(product.category);
        expect(responseData.product.stock).toBe(product.stock);
      }),
      { numRuns: 100 }
    );
  }, 30000);
});
