const axios = require('axios');

async function testLogin() {
  const baseURL = 'http://localhost:3001/api/v1';
  
  // Test users from the database
  const testUsers = [
    { email: 'admin@tradenxt.com', password: 'Admin123!' },
    { email: 'rajesh@abcmfg.com', password: 'Customer123!' },
    { email: 'ops@tradenxt.com', password: 'Admin123!' },
    { email: 'purchaser@abcmfg.com', password: 'Customer123!' }
  ];

  console.log('🔍 Testing TradeNXT Login API...\n');

  for (const user of testUsers) {
    try {
      console.log(`Testing login for: ${user.email}`);
      
      const response = await axios.post(`${baseURL}/auth/login`, {
        email: user.email,
        password: user.password
      });

      console.log('✅ Login successful!');
      console.log('Status:', response.status);
      console.log('User:', response.data.user?.email);
      console.log('Role:', response.data.user?.role);
      console.log('Token received:', !!response.data.token);
      console.log('---');

    } catch (error) {
      console.log('❌ Login failed');
      console.log('Status:', error.response?.status);
      console.log('Error:', error.response?.data?.message || error.message);
      console.log('---');
    }
  }

  // Test server health
  try {
    console.log('\n🏥 Testing server health...');
    const healthResponse = await axios.get(`${baseURL}/health`);
    console.log('✅ Server health check passed');
    console.log('Status:', healthResponse.status);
  } catch (error) {
    console.log('❌ Server health check failed');
    console.log('Error:', error.message);
  }
}

testLogin();