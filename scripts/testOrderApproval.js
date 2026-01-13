/**
 * Test Order Approval Flow
 * Tests the complete order approval workflow
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api/v1';

const CENTRAL_ADMIN = { email: 'rajesh@abcmfg.com', password: 'Customer123!' };

const log = (msg, type = 'info') => {
  const colors = {
    info: '\x1b[36m',
    success: '\x1b[32m',
    error: '\x1b[31m',
    warning: '\x1b[33m',
    reset: '\x1b[0m'
  };
  console.log(`${colors[type]}${msg}${colors.reset}`);
};

async function testOrderApproval() {
  log('\n========== ORDER APPROVAL FLOW TEST ==========\n', 'info');

  try {
    // 1. Login as Central Admin
    log('1. Logging in as Central Admin...', 'info');
    const loginResponse = await axios.post(`${BASE_URL}/auth/login`, CENTRAL_ADMIN);
    const token = loginResponse.data.accessToken;
    log(`   ✅ Logged in successfully. User: ${loginResponse.data.user.firstName} ${loginResponse.data.user.lastName}`, 'success');
    log(`   Role: ${loginResponse.data.user.role}, UserType: ${loginResponse.data.user.userType}`, 'info');

    const headers = { Authorization: `Bearer ${token}` };

    // 2. Get pending approval orders
    log('\n2. Fetching pending approval orders...', 'info');
    const pendingResponse = await axios.get(`${BASE_URL}/orders/pending-approval`, { headers });
    const pendingOrders = pendingResponse.data.orders || [];
    log(`   ✅ Found ${pendingOrders.length} pending orders`, 'success');

    if (pendingOrders.length === 0) {
      log('   ⚠️ No pending orders to approve. Creating a test order...', 'warning');
      
      // Get products first
      const productsResponse = await axios.get(`${BASE_URL}/products`, { headers });
      const products = productsResponse.data.products || [];
      
      if (products.length > 0) {
        // Create a test order
        const orderData = {
          items: [{ productId: products[0]._id, quantity: 1 }]
        };
        
        const createOrderResponse = await axios.post(`${BASE_URL}/orders`, orderData, { headers });
        log(`   ✅ Created test order: ${createOrderResponse.data.order.orderNumber}`, 'success');
        
        // Fetch pending orders again
        const newPendingResponse = await axios.get(`${BASE_URL}/orders/pending-approval`, { headers });
        pendingOrders.push(...(newPendingResponse.data.orders || []));
      }
    }

    if (pendingOrders.length > 0) {
      const orderToApprove = pendingOrders[0];
      log(`\n3. Approving order: ${orderToApprove.orderNumber}...`, 'info');
      log(`   Order ID: ${orderToApprove._id}`, 'info');
      log(`   Current Status: ${orderToApprove.status}`, 'info');
      log(`   Approval Status: ${orderToApprove.approvalStatus}`, 'info');

      try {
        const approveResponse = await axios.post(
          `${BASE_URL}/orders/${orderToApprove._id}/approve`,
          { comments: 'Approved via test script' },
          { headers }
        );
        
        log(`   ✅ Order approved successfully!`, 'success');
        log(`   New Status: ${approveResponse.data.orderStatus}`, 'success');
        log(`   Approval Status: ${approveResponse.data.approvalStatus}`, 'success');
      } catch (approveError) {
        log(`   ❌ Approval failed: ${approveError.response?.data?.error || approveError.message}`, 'error');
        
        // Log more details
        if (approveError.response) {
          log(`   Status Code: ${approveError.response.status}`, 'error');
          log(`   Response: ${JSON.stringify(approveError.response.data)}`, 'error');
        }
      }
    }

    // 4. Verify order status
    if (pendingOrders.length > 0) {
      log('\n4. Verifying order status...', 'info');
      const orderResponse = await axios.get(`${BASE_URL}/orders/${pendingOrders[0]._id}`, { headers });
      const order = orderResponse.data.order;
      log(`   Order Number: ${order.orderNumber}`, 'info');
      log(`   Status: ${order.status}`, 'info');
      log(`   Approval Status: ${order.approvalStatus}`, 'info');
      
      if (order.status === 'approved' || order.approvalStatus === 'approved') {
        log(`   ✅ Order approval verified!`, 'success');
      } else {
        log(`   ⚠️ Order status is ${order.status}`, 'warning');
      }
    }

    log('\n========== TEST COMPLETE ==========\n', 'success');

  } catch (error) {
    log(`\n❌ Test failed: ${error.message}`, 'error');
    if (error.response) {
      log(`Status: ${error.response.status}`, 'error');
      log(`Response: ${JSON.stringify(error.response.data)}`, 'error');
    }
  }
}

testOrderApproval();
