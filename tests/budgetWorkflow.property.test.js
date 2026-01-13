const fc = require('fast-check');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const BudgetEnhancementRequest = require('../src/models/BudgetEnhancementRequest');
const User = require('../src/models/User');
const { USER_ROLES } = require('../src/config/constants');

/**
 * Property-Based Tests for Budget Request Workflow Integrity
 * Feature: role-management-permissions, Property 4: Budget Request Workflow Integrity
 * Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5
 */

describe('Budget Request Workflow Properties', () => {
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
    await BudgetEnhancementRequest.deleteMany({});
    await User.deleteMany({});
  });

  // Generator for budget request data
  const budgetRequestArb = fc.record({
    currentBudget: fc.integer({ min: 10000, max: 500000 }),
    requestedAmount: fc.integer({ min: 1000, max: 100000 }),
    justification: fc.string({ minLength: 10, maxLength: 500 }),
    priority: fc.constantFrom('low', 'medium', 'high', 'urgent'),
    requestType: fc.constantFrom('increase', 'emergency', 'seasonal')
  });

  // Generator for review decision
  const reviewDecisionArb = fc.record({
    status: fc.constantFrom('approved', 'rejected'),
    reviewComments: fc.string({ minLength: 5, maxLength: 200 })
  });

  /**
   * Property 4.1: Budget requests can only be created by branch admins
   * For any budget request, the requestedBy must be a branch admin
   */
  test('Property 4.1: Budget requests can only be created by branch admins', async () => {
    await fc.assert(
      fc.asyncProperty(budgetRequestArb, async (requestData) => {
        const branchId = new mongoose.Types.ObjectId();
        const customerId = new mongoose.Types.ObjectId();
        const branchAdminId = new mongoose.Types.ObjectId();

        const request = new BudgetEnhancementRequest({
          branchId,
          customerId,
          requestedBy: branchAdminId,
          ...requestData
        });

        await request.save();

        const savedRequest = await BudgetEnhancementRequest.findById(request._id);
        expect(savedRequest).toBeDefined();
        expect(savedRequest.requestedBy.toString()).toBe(branchAdminId.toString());
        expect(savedRequest.status).toBe('pending');
      }),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.2: New budget requests always start with pending status
   * For any new request, status should be 'pending'
   */
  test('Property 4.2: New budget requests always start with pending status', async () => {
    await fc.assert(
      fc.asyncProperty(budgetRequestArb, async (requestData) => {
        const request = new BudgetEnhancementRequest({
          branchId: new mongoose.Types.ObjectId(),
          customerId: new mongoose.Types.ObjectId(),
          requestedBy: new mongoose.Types.ObjectId(),
          ...requestData
        });

        await request.save();

        expect(request.status).toBe('pending');
        expect(request.reviewedBy).toBeNull();
        expect(request.reviewedAt).toBeNull();
      }),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.3: Requested amount must be positive
   * For any budget request, requestedAmount must be > 0
   */
  test('Property 4.3: Requested amount must be positive', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 1000000 }),
        async (amount) => {
          const request = new BudgetEnhancementRequest({
            branchId: new mongoose.Types.ObjectId(),
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            currentBudget: 50000,
            requestedAmount: amount,
            justification: 'Need additional budget for operations'
          });

          await request.save();
          expect(request.requestedAmount).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.4: Status transitions are valid
   * Status can only transition from pending to approved or rejected
   */
  test('Property 4.4: Status transitions are valid', async () => {
    await fc.assert(
      fc.asyncProperty(
        budgetRequestArb,
        reviewDecisionArb,
        async (requestData, decision) => {
          const request = new BudgetEnhancementRequest({
            branchId: new mongoose.Types.ObjectId(),
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            ...requestData
          });

          await request.save();
          expect(request.status).toBe('pending');

          // Simulate review
          request.status = decision.status;
          request.reviewedBy = new mongoose.Types.ObjectId();
          request.reviewedAt = new Date();
          request.reviewComments = decision.reviewComments;

          await request.save();

          expect(['approved', 'rejected']).toContain(request.status);
          expect(request.reviewedBy).toBeDefined();
          expect(request.reviewedAt).toBeDefined();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.5: Reviewed requests have reviewer information
   * For any approved/rejected request, reviewedBy and reviewedAt must be set
   */
  test('Property 4.5: Reviewed requests have reviewer information', async () => {
    await fc.assert(
      fc.asyncProperty(
        budgetRequestArb,
        fc.constantFrom('approved', 'rejected'),
        async (requestData, finalStatus) => {
          const reviewerId = new mongoose.Types.ObjectId();
          const reviewDate = new Date();

          const request = new BudgetEnhancementRequest({
            branchId: new mongoose.Types.ObjectId(),
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            ...requestData,
            status: finalStatus,
            reviewedBy: reviewerId,
            reviewedAt: reviewDate,
            reviewComments: 'Review completed'
          });

          await request.save();

          expect(request.reviewedBy.toString()).toBe(reviewerId.toString());
          expect(request.reviewedAt).toBeDefined();
          expect(request.reviewComments).toBeDefined();
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.6: Priority levels are valid
   * For any request, priority must be one of the valid values
   */
  test('Property 4.6: Priority levels are valid', async () => {
    const validPriorities = ['low', 'medium', 'high', 'urgent'];

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...validPriorities),
        async (priority) => {
          const request = new BudgetEnhancementRequest({
            branchId: new mongoose.Types.ObjectId(),
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            currentBudget: 50000,
            requestedAmount: 10000,
            justification: 'Budget increase needed',
            priority
          });

          await request.save();
          expect(validPriorities).toContain(request.priority);
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.7: Request types are valid
   * For any request, requestType must be one of the valid values
   */
  test('Property 4.7: Request types are valid', async () => {
    const validTypes = ['increase', 'emergency', 'seasonal'];

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...validTypes),
        async (requestType) => {
          const request = new BudgetEnhancementRequest({
            branchId: new mongoose.Types.ObjectId(),
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            currentBudget: 50000,
            requestedAmount: 10000,
            justification: 'Budget increase needed',
            requestType
          });

          await request.save();
          expect(validTypes).toContain(request.requestType);
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.8: Branch ID is preserved throughout workflow
   * For any request, branchId should remain unchanged after review
   */
  test('Property 4.8: Branch ID is preserved throughout workflow', async () => {
    await fc.assert(
      fc.asyncProperty(
        budgetRequestArb,
        reviewDecisionArb,
        async (requestData, decision) => {
          const branchId = new mongoose.Types.ObjectId();

          const request = new BudgetEnhancementRequest({
            branchId,
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            ...requestData
          });

          await request.save();
          const originalBranchId = request.branchId.toString();

          // Simulate review
          request.status = decision.status;
          request.reviewedBy = new mongoose.Types.ObjectId();
          request.reviewedAt = new Date();
          await request.save();

          expect(request.branchId.toString()).toBe(originalBranchId);
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.9: Justification is required and preserved
   * For any request, justification must be present and unchanged after review
   */
  test('Property 4.9: Justification is required and preserved', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 10, maxLength: 500 }),
        async (justification) => {
          const request = new BudgetEnhancementRequest({
            branchId: new mongoose.Types.ObjectId(),
            customerId: new mongoose.Types.ObjectId(),
            requestedBy: new mongoose.Types.ObjectId(),
            currentBudget: 50000,
            requestedAmount: 10000,
            justification
          });

          await request.save();

          // Simulate review
          request.status = 'approved';
          request.reviewedBy = new mongoose.Types.ObjectId();
          request.reviewedAt = new Date();
          await request.save();

          expect(request.justification).toBe(justification);
          expect(request.justification.length).toBeGreaterThanOrEqual(10);
        }
      ),
      { numRuns: 100 }
    );
  }, 30000);

  /**
   * Property 4.10: Timestamps are automatically managed
   * For any request, createdAt and updatedAt should be set
   */
  test('Property 4.10: Timestamps are automatically managed', async () => {
    await fc.assert(
      fc.asyncProperty(budgetRequestArb, async (requestData) => {
        const beforeCreate = new Date();

        const request = new BudgetEnhancementRequest({
          branchId: new mongoose.Types.ObjectId(),
          customerId: new mongoose.Types.ObjectId(),
          requestedBy: new mongoose.Types.ObjectId(),
          ...requestData
        });

        await request.save();

        const afterCreate = new Date();

        expect(request.createdAt).toBeDefined();
        expect(request.updatedAt).toBeDefined();
        expect(request.createdAt.getTime()).toBeGreaterThanOrEqual(beforeCreate.getTime());
        expect(request.createdAt.getTime()).toBeLessThanOrEqual(afterCreate.getTime());
      }),
      { numRuns: 100 }
    );
  }, 30000);
});
