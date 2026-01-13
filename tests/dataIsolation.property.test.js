const fc = require('fast-check');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../src/models/User');
const { filterBranchData, preventCrossBranchAccess } = require('../src/middleware/auth');
const { USER_ROLES } = require('../src/config/constants');

/**
 * Property-Based Tests for Data Isolation by Branch
 * Feature: role-management-permissions, Property 3: Data Isolation by Branch
 * Validates: Requirements 2.4
 */

describe('Data Isolation Properties', () => {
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

  // Generator for branch IDs
  const branchIdArb = fc.uuid().map(id => new mongoose.Types.ObjectId().toString());

  // Generator for order objects
  const orderArb = (branchId) => fc.record({
    _id: fc.constant(new mongoose.Types.ObjectId().toString()),
    branchId: fc.constant(branchId),
    orderNumber: fc.string({ minLength: 5, maxLength: 10 }),
    status: fc.constantFrom('pending', 'approved', 'rejected', 'processing'),
    totalAmount: fc.float({ min: 100, max: 10000 })
  });

  // Generator for user objects
  const userObjArb = (branchId) => fc.record({
    _id: fc.constant(new mongoose.Types.ObjectId().toString()),
    branchId: fc.constant(branchId),
    firstName: fc.string({ minLength: 2, maxLength: 20 }),
    lastName: fc.string({ minLength: 2, maxLength: 20 }),
    email: fc.emailAddress()
  });

  // Generator for budget request objects
  const budgetRequestArb = (branchId) => fc.record({
    _id: fc.constant(new mongoose.Types.ObjectId().toString()),
    branchId: fc.constant(branchId),
    requestedAmount: fc.float({ min: 1000, max: 100000 }),
    status: fc.constantFrom('pending', 'approved', 'rejected')
  });

  /**
   * Property 3.1: Branch admins can only see their own branch's orders
   * For any branch admin, orders from other branches should be filtered out
   */
  test('Property 3.1: Branch admins can only see their own branch orders', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        fc.array(fc.nat({ max: 5 }), { minLength: 1, maxLength: 5 }),
        fc.array(fc.nat({ max: 5 }), { minLength: 1, maxLength: 5 }),
        async (userBranchId, otherBranchId, ownOrderCounts, otherOrderCounts) => {
          // Skip if branches are the same
          if (userBranchId === otherBranchId) return true;

          // Create branch admin user
          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: userBranchId
          };

          // Generate orders for user's branch and other branch
          const ownOrders = ownOrderCounts.map(() => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: userBranchId,
            orderNumber: `ORD-${Math.random().toString(36).substring(2, 8)}`,
            status: 'pending'
          }));

          const otherOrders = otherOrderCounts.map(() => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: otherBranchId,
            orderNumber: `ORD-${Math.random().toString(36).substring(2, 8)}`,
            status: 'pending'
          }));

          const allOrders = [...ownOrders, ...otherOrders];

          // Mock request and response
          const req = { user: branchAdmin };
          let responseData = null;
          const res = {
            json: function(data) {
              responseData = data;
            }
          };
          const next = jest.fn();

          // Apply filter middleware
          filterBranchData(req, res, next);
          expect(next).toHaveBeenCalled();

          // Send response with all orders
          res.json({ orders: allOrders });

          // Verify only user's branch orders are returned
          expect(responseData.orders).toBeDefined();
          expect(responseData.orders.length).toBe(ownOrders.length);
          responseData.orders.forEach(order => {
            expect(order.branchId).toBe(userBranchId);
          });
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.2: Branch admins can only see users from their own branch
   * For any branch admin, users from other branches should be filtered out
   */
  test('Property 3.2: Branch admins can only see their own branch users', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 5 }),
        async (userBranchId, otherBranchId, ownUserCount, otherUserCount) => {
          if (userBranchId === otherBranchId) return true;

          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: userBranchId
          };

          // Generate users for both branches
          const ownUsers = Array.from({ length: ownUserCount }, (_, i) => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: userBranchId,
            firstName: `User${i}`,
            email: `user${i}@branch.com`
          }));

          const otherUsers = Array.from({ length: otherUserCount }, (_, i) => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: otherBranchId,
            firstName: `Other${i}`,
            email: `other${i}@branch.com`
          }));

          const allUsers = [...ownUsers, ...otherUsers];

          const req = { user: branchAdmin };
          let responseData = null;
          const res = {
            json: function(data) {
              responseData = data;
            }
          };
          const next = jest.fn();

          filterBranchData(req, res, next);
          res.json({ users: allUsers });

          expect(responseData.users.length).toBe(ownUserCount);
          responseData.users.forEach(user => {
            expect(user.branchId).toBe(userBranchId);
          });
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.3: Branch admins can only see their own budget requests
   * For any branch admin, budget requests from other branches should be filtered out
   */
  test('Property 3.3: Branch admins can only see their own budget requests', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        fc.integer({ min: 0, max: 5 }),
        fc.integer({ min: 0, max: 5 }),
        async (userBranchId, otherBranchId, ownRequestCount, otherRequestCount) => {
          if (userBranchId === otherBranchId) return true;

          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: userBranchId
          };

          const ownRequests = Array.from({ length: ownRequestCount }, () => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: userBranchId,
            requestedAmount: Math.random() * 10000,
            status: 'pending'
          }));

          const otherRequests = Array.from({ length: otherRequestCount }, () => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: otherBranchId,
            requestedAmount: Math.random() * 10000,
            status: 'pending'
          }));

          const allRequests = [...ownRequests, ...otherRequests];

          const req = { user: branchAdmin };
          let responseData = null;
          const res = {
            json: function(data) {
              responseData = data;
            }
          };
          const next = jest.fn();

          filterBranchData(req, res, next);
          res.json({ requests: allRequests });

          expect(responseData.requests.length).toBe(ownRequestCount);
          responseData.requests.forEach(request => {
            expect(request.branchId).toBe(userBranchId);
          });
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.4: Cross-branch access is prevented via URL params
   * For any branch admin trying to access another branch via URL params, access should be denied
   */
  test('Property 3.4: Cross-branch access prevented via URL params', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        async (userBranchId, targetBranchId) => {
          if (userBranchId === targetBranchId) return true;

          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: userBranchId
          };

          const req = {
            user: branchAdmin,
            params: { branchId: targetBranchId },
            query: {},
            body: {}
          };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          preventCrossBranchAccess(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(res.json).toHaveBeenCalledWith({
            error: 'Access denied. You can only access data from your own branch.'
          });
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.5: Cross-branch access is prevented via query params
   * For any branch admin trying to access another branch via query params, access should be denied
   */
  test('Property 3.5: Cross-branch access prevented via query params', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        async (userBranchId, targetBranchId) => {
          if (userBranchId === targetBranchId) return true;

          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: userBranchId
          };

          const req = {
            user: branchAdmin,
            params: {},
            query: { branchId: targetBranchId },
            body: {}
          };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          preventCrossBranchAccess(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.6: Cross-branch access is prevented via request body
   * For any branch admin trying to access another branch via body params, access should be denied
   */
  test('Property 3.6: Cross-branch access prevented via request body', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        async (userBranchId, targetBranchId) => {
          if (userBranchId === targetBranchId) return true;

          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: userBranchId
          };

          const req = {
            user: branchAdmin,
            params: {},
            query: {},
            body: { branchId: targetBranchId }
          };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          preventCrossBranchAccess(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.7: Branch admins can access their own branch data
   * For any branch admin accessing their own branch, access should be allowed
   */
  test('Property 3.7: Branch admins can access their own branch data', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        async (branchId) => {
          const branchAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.BRANCH_ADMIN,
            userType: 'branch_admin',
            branchId: branchId
          };

          // Test with params
          const reqParams = {
            user: branchAdmin,
            params: { branchId: branchId },
            query: {},
            body: {}
          };
          const resParams = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const nextParams = jest.fn();

          preventCrossBranchAccess(reqParams, resParams, nextParams);
          expect(nextParams).toHaveBeenCalled();
          expect(resParams.status).not.toHaveBeenCalled();

          // Test with query
          const reqQuery = {
            user: branchAdmin,
            params: {},
            query: { branchId: branchId },
            body: {}
          };
          const resQuery = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const nextQuery = jest.fn();

          preventCrossBranchAccess(reqQuery, resQuery, nextQuery);
          expect(nextQuery).toHaveBeenCalled();

          // Test with body
          const reqBody = {
            user: branchAdmin,
            params: {},
            query: {},
            body: { branchId: branchId }
          };
          const resBody = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const nextBody = jest.fn();

          preventCrossBranchAccess(reqBody, resBody, nextBody);
          expect(nextBody).toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.8: Central admins can access all branch data
   * For any central admin, access to any branch should be allowed
   */
  test('Property 3.8: Central admins can access all branch data', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        async (userBranchId, targetBranchId) => {
          const centralAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.CENTRAL_ADMIN,
            userType: 'central_admin',
            branchId: userBranchId
          };

          const req = {
            user: centralAdmin,
            params: { branchId: targetBranchId },
            query: {},
            body: {}
          };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          preventCrossBranchAccess(req, res, next);

          expect(next).toHaveBeenCalled();
          expect(res.status).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.9: Super admins can access all branch data
   * For any super admin, access to any branch should be allowed
   */
  test('Property 3.9: Super admins can access all branch data', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        async (targetBranchId) => {
          const superAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.SUPER_ADMIN,
            userType: 'super_admin'
          };

          const req = {
            user: superAdmin,
            params: { branchId: targetBranchId },
            query: {},
            body: {}
          };
          const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
          };
          const next = jest.fn();

          preventCrossBranchAccess(req, res, next);

          expect(next).toHaveBeenCalled();
          expect(res.status).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 3.10: Data filtering does not affect central admins
   * For any central admin, all data should be returned unfiltered
   */
  test('Property 3.10: Data filtering does not affect central admins', async () => {
    await fc.assert(
      fc.asyncProperty(
        branchIdArb,
        branchIdArb,
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 5 }),
        async (branch1Id, branch2Id, count1, count2) => {
          const centralAdmin = {
            _id: new mongoose.Types.ObjectId(),
            role: USER_ROLES.CENTRAL_ADMIN,
            userType: 'central_admin'
          };

          const orders1 = Array.from({ length: count1 }, () => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: branch1Id
          }));

          const orders2 = Array.from({ length: count2 }, () => ({
            _id: new mongoose.Types.ObjectId().toString(),
            branchId: branch2Id
          }));

          const allOrders = [...orders1, ...orders2];

          const req = { user: centralAdmin };
          let responseData = null;
          const res = {
            json: function(data) {
              responseData = data;
            }
          };
          const next = jest.fn();

          filterBranchData(req, res, next);
          res.json({ orders: allOrders });

          // Central admin should see all orders
          expect(responseData.orders.length).toBe(allOrders.length);
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);
});
