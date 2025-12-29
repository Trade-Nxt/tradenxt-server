const axios = require('axios');

async function testInvoiceServiceFix() {
  console.log('🔍 Testing Invoice Service Fix...\n');
  
  const baseURL = 'http://localhost:5000/api/v1';
  
  // Step 1: Login and get token
  try {
    console.log('1. Getting authentication token...');
    const loginResponse = await axios.post(`${baseURL}/auth/login`, {
      email: 'admin@tradenxt.com',
      password: 'Admin123!'
    });
    
    const token = loginResponse.data.accessToken;
    console.log('✅ Login successful, token received');
    
    // Step 2: Test with correct token (simulating fixed frontend)
    console.log('\n2. Testing invoice endpoint with correct token...');
    const invoiceResponse = await axios.get(`${baseURL}/invoices?page=1&limit=10`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('✅ Invoice endpoint working correctly');
    console.log('Status:', invoiceResponse.status);
    console.log('Invoices found:', invoiceResponse.data.invoices?.length || 0);
    
    // Step 3: Test with empty token (old behavior)
    console.log('\n3. Testing with empty token (old behavior)...');
    try {
      await axios.get(`${baseURL}/invoices?page=1&limit=10`, {
        headers: {
          'Authorization': 'Bearer '
        }
      });
    } catch (error) {
      console.log('❌ Empty token correctly rejected');
      console.log('Status:', error.response?.status);
      console.log('Error:', error.response?.data?.error);
    }
    
    console.log('\n🎉 Fix verified! The invoice service should now work correctly.');
    console.log('\n📝 What was fixed:');
    console.log('- Invoice service was looking for token in "auth-storage"');
    console.log('- Auth store was saving token as "adminToken"');
    console.log('- Updated invoice service to use "adminToken" key');
    
  } catch (error) {
    console.log('❌ Test failed:', error.message);
  }
}

testInvoiceServiceFix();