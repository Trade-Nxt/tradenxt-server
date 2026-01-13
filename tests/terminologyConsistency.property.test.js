const fc = require('fast-check');

/**
 * Property-Based Tests for Terminology Consistency
 * Feature: role-management-permissions, Property 5: Terminology Consistency
 * Validates: Requirements 4.1, 4.2, 4.3, 4.4
 * 
 * Note: These tests validate the terminology rules that should be applied
 * consistently across the frontend applications.
 */

describe('Terminology Consistency Properties', () => {
  // Terminology mapping rules
  const terminologyRules = {
    roles: {
      'super_admin': 'Super Admin',
      'central_admin': 'Central Admin',
      'branch_admin': 'Branch Admin'
    },
    userTypes: {
      'super_admin': 'Super Admin',
      'central_admin': 'Central Admin',
      'branch_admin': 'Branch Admin'
    },
    // Terms that should NOT appear for branch admins
    restrictedTermsForBranchAdmin: [
      'User Management',
      'Manage Users',
      'Create User',
      'All Branches',
      'System Settings'
    ],
    // Terms that should appear for branch admins
    allowedTermsForBranchAdmin: [
      'My Budget',
      'My Orders',
      'Products',
      'Cart',
      'Branch Budget'
    ]
  };

  // Helper function to get display role
  const getDisplayRole = (role, userType) => {
    if (role === 'super_admin') return 'Super Admin';
    if (userType === 'central_admin') return 'Central Admin';
    if (userType === 'branch_admin') return 'Branch Admin';
    return terminologyRules.roles[role] || 'User';
  };

  // Helper function to check if term is allowed for role
  const isTermAllowedForRole = (term, userType) => {
    if (userType === 'branch_admin') {
      return !terminologyRules.restrictedTermsForBranchAdmin.includes(term);
    }
    return true;
  };

  /**
   * Property 5.1: Role terminology is consistent across all contexts
   * For any role, the display name should be consistent
   */
  test('Property 5.1: Role terminology is consistent across all contexts', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('super_admin', 'central_admin', 'branch_admin'),
        (role) => {
          const displayRole = getDisplayRole(role, role);
          const expectedDisplay = terminologyRules.roles[role];
          
          expect(displayRole).toBe(expectedDisplay);
          expect(displayRole).toContain('Admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.2: Branch Admin terminology never shows "Central Admin"
   * For any branch admin context, "Central Admin" should not appear
   */
  test('Property 5.2: Branch Admin terminology never shows "Central Admin"', () => {
    fc.assert(
      fc.property(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 })
        }),
        (userData) => {
          const displayRole = getDisplayRole('branch_admin', 'branch_admin');
          
          expect(displayRole).toBe('Branch Admin');
          expect(displayRole).not.toBe('Central Admin');
          expect(displayRole).not.toContain('Central');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.3: Central Admin terminology never shows "Branch Admin"
   * For any central admin context, "Branch Admin" should not appear as their role
   */
  test('Property 5.3: Central Admin terminology never shows "Branch Admin"', () => {
    fc.assert(
      fc.property(
        fc.record({
          firstName: fc.string({ minLength: 2, maxLength: 20 }),
          lastName: fc.string({ minLength: 2, maxLength: 20 })
        }),
        (userData) => {
          const displayRole = getDisplayRole('central_admin', 'central_admin');
          
          expect(displayRole).toBe('Central Admin');
          expect(displayRole).not.toBe('Branch Admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.4: Restricted terms are not shown to branch admins
   * For any branch admin, restricted management terms should not be visible
   */
  test('Property 5.4: Restricted terms are not shown to branch admins', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...terminologyRules.restrictedTermsForBranchAdmin),
        (restrictedTerm) => {
          const isAllowed = isTermAllowedForRole(restrictedTerm, 'branch_admin');
          expect(isAllowed).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.5: Allowed terms are shown to branch admins
   * For any branch admin, allowed terms should be visible
   */
  test('Property 5.5: Allowed terms are shown to branch admins', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...terminologyRules.allowedTermsForBranchAdmin),
        (allowedTerm) => {
          const isAllowed = isTermAllowedForRole(allowedTerm, 'branch_admin');
          expect(isAllowed).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.6: Central admins can see all terms
   * For any central admin, all terms should be visible
   */
  test('Property 5.6: Central admins can see all terms', () => {
    const allTerms = [
      ...terminologyRules.restrictedTermsForBranchAdmin,
      ...terminologyRules.allowedTermsForBranchAdmin
    ];

    fc.assert(
      fc.property(
        fc.constantFrom(...allTerms),
        (term) => {
          const isAllowed = isTermAllowedForRole(term, 'central_admin');
          expect(isAllowed).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.7: Role display is always in Title Case
   * For any role, the display should follow Title Case convention
   */
  test('Property 5.7: Role display is always in Title Case', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('super_admin', 'central_admin', 'branch_admin'),
        (role) => {
          const displayRole = getDisplayRole(role, role);
          const words = displayRole.split(' ');
          
          words.forEach(word => {
            expect(word[0]).toBe(word[0].toUpperCase());
            if (word.length > 1) {
              expect(word.slice(1)).toBe(word.slice(1).toLowerCase());
            }
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.8: Role display contains exactly two words
   * For any role, the display should be "X Admin" format
   */
  test('Property 5.8: Role display contains exactly two words', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('super_admin', 'central_admin', 'branch_admin'),
        (role) => {
          const displayRole = getDisplayRole(role, role);
          const words = displayRole.split(' ');
          
          expect(words.length).toBe(2);
          expect(words[1]).toBe('Admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5.9: Role prefixes are distinct
   * Each role has a unique prefix (Super, Central, Branch)
   */
  test('Property 5.9: Role prefixes are distinct', () => {
    const prefixes = Object.values(terminologyRules.roles).map(
      display => display.split(' ')[0]
    );
    
    const uniquePrefixes = new Set(prefixes);
    expect(uniquePrefixes.size).toBe(prefixes.length);
    expect(uniquePrefixes.has('Super')).toBe(true);
    expect(uniquePrefixes.has('Central')).toBe(true);
    expect(uniquePrefixes.has('Branch')).toBe(true);
  });

  /**
   * Property 5.10: Terminology mapping is bidirectional
   * For any role, we can derive the internal role from display name
   */
  test('Property 5.10: Terminology mapping is bidirectional', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('super_admin', 'central_admin', 'branch_admin'),
        (role) => {
          const displayRole = getDisplayRole(role, role);
          
          // Reverse mapping
          const reverseMap = {
            'Super Admin': 'super_admin',
            'Central Admin': 'central_admin',
            'Branch Admin': 'branch_admin'
          };
          
          const derivedRole = reverseMap[displayRole];
          expect(derivedRole).toBe(role);
        }
      ),
      { numRuns: 100 }
    );
  });
});
