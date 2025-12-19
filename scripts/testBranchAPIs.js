require('dotenv').config();
const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api/v1';
let mainAdminToken = '';
let branchUserToken = '';
let customerId = '';
let branchId = '';

// Colors for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

const log = {
  success: (msg) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
  info: (msg) => console.log(`${colors.blue}ℹ${colors.reset} ${msg}`),
  section: (msg) => console.log(`\n${colors.yellow}${msg}${colors.reset}`)
};

// Test 1: Login as Main Admin
async function testMainAdminLogin() {
  log.section('TEST 1: Main Admin Login');
  try {
    const response = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'admin@acmecorp.com',
      password: 'Admin123!'
    });
    
    mainAdminToken = response.data.accessToken;
    customerId = response.data.user.customerId;
    
    log.success(`Main admin logged in successfully`);
    log.info(`Token: ${mainAdminToken.substring(0, 20)}...`);
    log.info(`Customer ID: ${customerId}`);
    return true;
  } catch (error) {
    log.error(`Main admin login failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 2: Get Branches
async function testGetBranches() {
  log.section('TEST 2: Get All Branches');
  try {
    const response = await axios.get(`${BASE_URL}/customers/${customerId}/branches`, {
      headers: { Authorization: `Bearer ${mainAdminToken}` }
    });
    
    const branches = response.data.branches;
    log.success(`Retrieved ${branches.length} branches`);
    
    if (branches.length > 0) {
      branchId = branches[0]._id;
      branches.forEach(b => {
        log.info(`  - ${b.branchName} (${b.branchCode})`);
      });
    }
    return true;
  } catch (error) {
    log.error(`Get branches failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 3: Get Branch Details
async function testGetBranchDetails() {
  log.section('TEST 3: Get Branch Details');
  try {
    const response = await axios.get(`${BASE_URL}/branches/${branchId}`, {
      headers: { Authorization: `Bearer ${mainAdminToken}` }
    });
    
    const branch = response.data.branch;
    log.success(`Retrieved branch: ${branch.branchName}`);
    log.info(`  Branch Code: ${branch.branchCode}`);
    log.info(`  Contact: ${branch.contactDetails.email}`);
    return true;
  } catch (error) {
    log.error(`Get branch details failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 4: Get Branch Budget
async function testGetBranchBudget() {
  log.section('TEST 4: Get Branch Budget');
  try {
    const response = await axios.get(`${BASE_URL}/budgets/branch/${branchId}`, {
      headers: { Authorization: `Bearer ${mainAdminToken}` }
    });
    
    const budget = response.data.budget;
    log.success(`Retrieved branch budget`);
    log.info(`  Allocated: ₹${budget.allocatedAmount.toLocaleString()}`);
    log.info(`  Used: ₹${budget.usedAmount.toLocaleString()}`);
    log.info(`  Available: ₹${budget.availableAmount.toLocaleString()}`);
    return true;
  } catch (error) {
    log.error(`Get branch budget failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 5: Get Budget Overview
async function testGetBudgetOverview() {
  log.section('TEST 5: Get Budget Overview');
  try {
    const response = await axios.get(`${BASE_URL}/budgets/overview`, {
      headers: { Authorization: `Bearer ${mainAdminToken}` }
    });
    
    const { summary, budgets } = response.data;
    log.success(`Retrieved budget overview`);
    log.info(`  Total Budgets: ${summary.totalBudgets}`);
    log.info(`  Total Allocated: ₹${summary.totalAllocated.toLocaleString()}`);
    log.info(`  Total Used: ₹${summary.totalUsed.toLocaleString()}`);
    log.info(`  Total Available: ₹${summary.totalAvailable.toLocaleString()}`);
    return true;
  } catch (error) {
    log.error(`Get budget overview failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 6: Login as Branch User
async function testBranchUserLogin() {
  log.section('TEST 6: Branch User Login');
  try {
    const response = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'raj@acmecorp-mumbai.com',
      password: 'Branch123!'
    });
    
    branchUserToken = response.data.accessToken;
    
    log.success(`Branch user logged in successfully`);
    log.info(`User Type: ${response.data.user.role}`);
    log.info(`Token: ${branchUserToken.substring(0, 20)}...`);
    return true;
  } catch (error) {
    log.error(`Branch user login failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 7: Branch User Access Control (should fail)
async function testBranchUserAccessControl() {
  log.section('TEST 7: Branch User Access Control (Should Fail)');
  try {
    await axios.get(`${BASE_URL}/customers/${customerId}/branches`, {
      headers: { Authorization: `Bearer ${branchUserToken}` }
    });
    
    log.error(`Branch user should NOT have access to branches list`);
    return false;
  } catch (error) {
    if (error.response?.status === 403) {
      log.success(`Access correctly denied for branch user`);
      return true;
    }
    log.error(`Unexpected error: ${error.message}`);
    return false;
  }
}

// Test 8: Branch User Can View Own Budget
async function testBranchUserViewBudget() {
  log.section('TEST 8: Branch User View Own Budget');
  try {
    const response = await axios.get(`${BASE_URL}/budgets/branch/${branchId}`, {
      headers: { Authorization: `Bearer ${branchUserToken}` }
    });
    
    const budget = response.data.budget;
    log.success(`Branch user can view own budget`);
    log.info(`  Available: ₹${budget.availableAmount.toLocaleString()}`);
    return true;
  } catch (error) {
    log.error(`Branch user view budget failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 9: Create New Branch
async function testCreateBranch() {
  log.section('TEST 9: Create New Branch');
  try {
    const response = await axios.post(
      `${BASE_URL}/customers/${customerId}/branches`,
      {
        branchName: 'Test Branch',
        contactDetails: {
          primaryContact: 'Test User',
          email: 'test@acmecorp-test.com',
          phone: '9999999999'
        },
        addresses: {
          billing: {
            street: 'Test Street',
            city: 'Test City',
            state: 'Test State',
            pincode: '123456',
            country: 'India'
          }
        },
        initialBudget: 100000
      },
      {
        headers: { Authorization: `Bearer ${mainAdminToken}` }
      }
    );
    
    const branch = response.data.branch;
    log.success(`Created new branch: ${branch.branchName}`);
    log.info(`  Branch Code: ${branch.branchCode}`);
    return true;
  } catch (error) {
    log.error(`Create branch failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Test 10: Get Pending Approval Orders
async function testGetPendingApprovals() {
  log.section('TEST 10: Get Pending Approval Orders');
  try {
    const response = await axios.get(`${BASE_URL}/orders/pending-approval`, {
      headers: { Authorization: `Bearer ${mainAdminToken}` }
    });
    
    const orders = response.data.orders;
    log.success(`Retrieved ${orders.length} pending approval orders`);
    return true;
  } catch (error) {
    log.error(`Get pending approvals failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n' + '='.repeat(60));
  console.log('  BRANCH SYSTEM API TESTS');
  console.log('='.repeat(60));
  
  const tests = [
    testMainAdminLogin,
    testGetBranches,
    testGetBranchDetails,
    testGetBranchBudget,
    testGetBudgetOverview,
    testBranchUserLogin,
    testBranchUserAccessControl,
    testBranchUserViewBudget,
    testCreateBranch,
    testGetPendingApprovals
  ];
  
  let passed = 0;
  let failed = 0;
  
  for (const test of tests) {
    const result = await test();
    if (result) passed++;
    else failed++;
    await new Promise(resolve => setTimeout(resolve, 500)); // Small delay between tests
  }
  
  log.section('TEST SUMMARY');
  console.log(`Total Tests: ${tests.length}`);
  console.log(`${colors.green}Passed: ${passed}${colors.reset}`);
  console.log(`${colors.red}Failed: ${failed}${colors.reset}`);
  console.log('='.repeat(60) + '\n');
}

// Check if server is running
async function checkServer() {
  try {
    await axios.get(`${BASE_URL.replace('/api/v1', '')}/health`);
    return true;
  } catch (error) {
    log.error('Server is not running on http://localhost:5000');
    log.info('Please start the server first: npm start');
    return false;
  }
}

// Main execution
(async () => {
  const serverRunning = await checkServer();
  if (serverRunning) {
    await runAllTests();
  }
  process.exit(0);
})();
