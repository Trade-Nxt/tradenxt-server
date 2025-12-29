const axios = require('axios');

async function testBothPorts() {
  const ports = [3001, 5000];
  
  for (const port of ports) {
    console.log(`\n🔍 Testing port ${port}...`);
    
    try {
      // Test health endpoint
      const healthResponse = await axios.get(`http://localhost:${port}/health`);
      console.log(`✅ Port ${port} - Health check passed`);
      console.log('Response:', healthResponse.data);
      
      // Test login
      const loginResponse = await axios.post(`http://localhost:${port}/api/v1/auth/login`, {
        email: 'admin@tradenxt.com',
        password: 'Admin123!'
      });
      
      console.log(`✅ Port ${port} - Login successful!`);
      console.log('User:', loginResponse.data.user?.email);
      console.log('Role:', loginResponse.data.user?.role);
      console.log('Token received:', !!loginResponse.data.accessToken);
      
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        console.log(`❌ Port ${port} - Server not running`);
      } else {
        console.log(`❌ Port ${port} - Error:`, error.response?.status, error.response?.data?.error || error.message);
      }
    }
  }
}

testBothPorts();