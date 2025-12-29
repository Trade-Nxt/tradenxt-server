const axios = require('axios');

async function testWebLogin() {
  const baseURL = 'http://localhost:5000/api/v1';
  
  // Test credentials that should work for web frontend
  const testUsers = [
    { email: 'rajesh@abcmfg.com', password: 'Customer123!', role: 'customer_admin' },
    { email: 'purchaser@abcmfg.com', password: 'Purchaser123!', role: 'purchaser' },
    { email: 'admin@tradenxt.com', password: 'Admin123!', role: 'super_admin' }
  ];

  console.log('🔍 Testing Web Frontend Login Credentials...\n');

  for (const user of testUsers) {
    try {
      console.log(`Testing: ${user.email}`);
      
      const response = await axios.post(`${baseURL}/auth/login`, {
        email: user.email,
        password: user.password
      });

      console.log('✅ Login successful!');
      console.log('User:', response.data.user?.email);
      console.log('Role:', response.data.user?.role);
      console.log('Customer ID:', response.data.user?.customerId || 'N/A');
      console.log('Token length:', response.data.accessToken?.length || 0);
      console.log('---');

    } catch (error) {
      console.log('❌ Login failed');
      console.log('Status:', error.response?.status);
      console.log('Error:', error.response?.data?.error || error.message);
      console.log('---');
    }
  }
}

testWebLogin();