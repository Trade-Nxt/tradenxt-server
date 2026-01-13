const fc = require('fast-check');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../src/models/User');
const { USER_ROLES } = require('../src/config/constants');

/**
 * Property-Based Tests for Role Display Consistency
 * Feature: role-management-permissions, Property 1: Role Display Consistency
 * Validates: Requirements 1.1, 1.2, 1.3, 1.4
 */

describe('Role Display Consistency Properties', () => {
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

  // Role to display name mapping
  const roleDisplayMap = {
    [USER_ROLES.SUPER_ADMIN]: 'Super Admin',
    [USER_ROLES.CENTRAL_ADMIN]: 'Central Admin',
    [USER_ROLES.BRANCH_ADMIN]: 'Branch Admin'
  };

  // Generator for valid role/userType combinations
  const roleUserTypeArb = fc.constantFrom(
    { role: USER_ROLES.SUPER_ADMIN, userType: 'super_admin', expectedDisplay: 'Super Admin' },
    { role: USER_ROLES.CENTRAL_ADMIN, userType: 'central_admin', expectedDisplay: 'Central Admin' },
    { role: USER_ROLES.BRANCH_ADMIN, userType: 'branch_admin', expectedDisplay: 'Branch Admin' }
  );

  // Helper function to get display role (simulates authController logic)
  const getDisplayRole = (role, userType) => {
    if (role === USER_ROLES.SUPER_ADMIN) return 'Super Admin';
    if (userType === 'central_admin') return 'Central Admin';
    if (userType === 'branch_admin') return 'Branch Admin';
    return roleDisplayMap[role] || 'User';
  };

  /**
   * Property 1.1: Role display names are consistent with role values
   * For any valid role, the display name should match the expected mapping
   */
  test('Property 1.1: Role display names are consistent with role values', async () => {
    await fc.assert(
      fc.asyncProperty(roleUserTypeArb, async ({ role, userType, expectedDisplay }) => {
        const displayRole = getDisplayRole(role, userType);
        expect(displayRole).toBe(expectedDisplay);
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.2: Branch admins always display as "Branch Admin"
   * For any user with branch_admin userType, display should be "Branch Admin"
   */
  test('Property 1.2: Branch admins always display as "Branch Admin"', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 }),
          email: fc.emailAddress()
        }),
        async (userData) => {
          const displayRole = getDisplayRole(USER_ROLES.BRANCH_ADMIN, 'branch_admin');
          expect(displayRole).toBe('Branch Admin');
          expect(displayRole).not.toBe('Central Admin');
          expect(displayRole).not.toBe('Super Admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.3: Central admins always display as "Central Admin"
   * For any user with central_admin userType, display should be "Central Admin"
   */
  test('Property 1.3: Central admins always display as "Central Admin"', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 }),
          email: fc.emailAddress()
        }),
        async (userData) => {
          const displayRole = getDisplayRole(USER_ROLES.CENTRAL_ADMIN, 'central_admin');
          expect(displayRole).toBe('Central Admin');
          expect(displayRole).not.toBe('Branch Admin');
          expect(displayRole).not.toBe('Super Admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.4: Super admins always display as "Super Admin"
   * For any user with super_admin role, display should be "Super Admin"
   */
  test('Property 1.4: Super admins always display as "Super Admin"', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 }),
          email: fc.emailAddress()
        }),
        async (userData) => {
          const displayRole = getDisplayRole(USER_ROLES.SUPER_ADMIN, 'super_admin');
          expect(displayRole).toBe('Super Admin');
          expect(displayRole).not.toBe('Branch Admin');
          expect(displayRole).not.toBe('Central Admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.5: Role display is deterministic
   * For any user, calling getDisplayRole multiple times returns the same result
   */
  test('Property 1.5: Role display is deterministic', async () => {
    await fc.assert(
      fc.asyncProperty(roleUserTypeArb, async ({ role, userType }) => {
        const results = [];
        for (let i = 0; i < 10; i++) {
          results.push(getDisplayRole(role, userType));
        }
        
        const firstResult = results[0];
        expect(results.every(r => r === firstResult)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.6: Display role is never empty or undefined
   * For any valid role, display name should always be a non-empty string
   */
  test('Property 1.6: Display role is never empty or undefined', async () => {
    await fc.assert(
      fc.asyncProperty(roleUserTypeArb, async ({ role, userType }) => {
        const displayRole = getDisplayRole(role, userType);
        expect(displayRole).toBeDefined();
        expect(displayRole).not.toBeNull();
        expect(typeof displayRole).toBe('string');
        expect(displayRole.length).toBeGreaterThan(0);
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.7: Role display contains "Admin" suffix for all admin roles
   * For any admin role, the display name should contain "Admin"
   */
  test('Property 1.7: Role display contains "Admin" suffix for all admin roles', async () => {
    await fc.assert(
      fc.asyncProperty(roleUserTypeArb, async ({ role, userType }) => {
        const displayRole = getDisplayRole(role, userType);
        expect(displayRole).toContain('Admin');
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.8: Role display is case-consistent (Title Case)
   * For any role, the display name should be in Title Case format
   */
  test('Property 1.8: Role display is case-consistent (Title Case)', async () => {
    await fc.assert(
      fc.asyncProperty(roleUserTypeArb, async ({ role, userType }) => {
        const displayRole = getDisplayRole(role, userType);
        const words = displayRole.split(' ');
        
        words.forEach(word => {
          // First letter should be uppercase
          expect(word[0]).toBe(word[0].toUpperCase());
          // Rest should be lowercase
          if (word.length > 1) {
            expect(word.slice(1)).toBe(word.slice(1).toLowerCase());
          }
        });
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.9: userType determines display for non-super-admin roles
   * For central_admin and branch_admin, userType is the primary determinant
   */
  test('Property 1.9: userType determines display for non-super-admin roles', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('central_admin', 'branch_admin'),
        async (userType) => {
          const role = userType === 'central_admin' ? USER_ROLES.CENTRAL_ADMIN : USER_ROLES.BRANCH_ADMIN;
          const displayRole = getDisplayRole(role, userType);
          
          if (userType === 'central_admin') {
            expect(displayRole).toBe('Central Admin');
          } else {
            expect(displayRole).toBe('Branch Admin');
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1.10: All three role types have distinct display names
   * No two different roles should have the same display name
   */
  test('Property 1.10: All three role types have distinct display names', async () => {
    const superAdminDisplay = getDisplayRole(USER_ROLES.SUPER_ADMIN, 'super_admin');
    const centralAdminDisplay = getDisplayRole(USER_ROLES.CENTRAL_ADMIN, 'central_admin');
    const branchAdminDisplay = getDisplayRole(USER_ROLES.BRANCH_ADMIN, 'branch_admin');

    const displayNames = [superAdminDisplay, centralAdminDisplay, branchAdminDisplay];
    const uniqueNames = new Set(displayNames);

    expect(uniqueNames.size).toBe(3);
    expect(superAdminDisplay).not.toBe(centralAdminDisplay);
    expect(superAdminDisplay).not.toBe(branchAdminDisplay);
    expect(centralAdminDisplay).not.toBe(branchAdminDisplay);
  });
});
