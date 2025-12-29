const axios = require('axios');

async function testLoginWithCorrectCredentials() {
  const baseURL = 'http://localhost:3001/api/v1';
  
  // Correct credentials from seed script
  const testUsers = [
    { email: 'admin@tradenxt.com', password: 'Admin123!', role: 'super_admin' },
    { email: 'ops@tradenxt.com', password: 'Ops123!', role: 'ops_admin' },
    { email: 'rajesh@abcmfg.com', password: 'Customer123!', role: 'customer_admin' },
    { email: 'priya@xyzelec.com', password: 'Customer123!', role: 'customer_admin' },
    { email: 'purchaser@abcmfg.com', password: 'Purchaser123!', role: 'purchaser' }
  ];

  console.log('🔍 Testing TradeNXT Login API with Correct Credentials...\n');

  for (const user of testUsers) {
    try {
      console.log(`Testing login for: ${user.email} (${user.role})`);
      
      const response = await axios.post(`${baseURL}/auth/login`, {
        email: user.email,
        password: user.password
      });

      console.log('✅ Login successful!');
      console.log('Status:', response.status);
      console.log('User:', response.data.user?.email);
      console.log('Role:', response.data.user?.role);
      console.log('Token received:', !!response.data.accessToken);
      console.log('Customer ID:', response.data.user?.customerId || 'N/A');
      console.log('---');

    } catch (error) {
      console.log('❌ Login failed');
      console.log('Status:', error.response?.status);
      console.log('Error:', error.response?.data?.error || error.message);
      console.log('---');
    }
  }

  // Test a protected endpoint with admin token
  try {
    console.log('\n🔐 Testing protected endpoint...');
    const loginResponse = await axios.post(`${baseURL}/auth/login`, {
      email: 'admin@tradenxt.com',
      password: 'Admin123!'
    });

    if (loginResponse.data.accessToken) {
      const meResponse = await axios.get(`${baseURL}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${loginResponse.data.accessToken}`
        }
      });
      
      console.log('✅ Protected endpoint test successful!');
      console.log('User data:', meResponse.data.user);
    }
  } catch (error) {
    console.log('❌ Protected endpoint test failed');
    console.log('Error:', error.response?.data?.error || error.message);
  }
}

testLoginWithCorrectCredentials();