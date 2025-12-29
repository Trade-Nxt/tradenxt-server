const axios = require('axios');

async function testInvoiceEndpoint() {
  const baseURL = 'http://localhost:5000/api/v1';
  
  console.log('🔍 Testing Invoice Endpoint Authentication Issue...\n');
  
  // Step 1: Login to get a valid token
  try {
    console.log('1. Getting authentication token...');
    const loginResponse = await axios.post(`${baseURL}/auth/login`, {
      email: 'admin@tradenxt.com',
      password: 'Admin123!'
    });
    
    const token = loginResponse.data.accessToken;
    console.log('✅ Login successful');
    console.log('Token received:', token ? 'Yes' : 'No');
    console.log('Token length:', token ? token.length : 0);
    
    // Step 2: Test invoice endpoint with proper token
    console.log('\n2. Testing invoice endpoint with proper token...');
    const invoiceResponse = await axios.get(`${baseURL}/invoices?page=1&limit=10`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('✅ Invoice endpoint test successful');
    console.log('Status:', invoiceResponse.status);
    console.log('Data received:', !!invoiceResponse.data);
    
  } catch (error) {
    if (error.response) {
      console.log('❌ Request failed');
      console.log('Status:', error.response.status);
      console.log('Error:', error.response.data);
      console.log('Headers sent:', error.config?.headers);
    } else {
      console.log('❌ Network error:', error.message);
    }
  }
  
  // Step 3: Test with empty token (simulate frontend issue)
  console.log('\n3. Testing with empty token (simulating frontend issue)...');
  try {
    await axios.get(`${baseURL}/invoices?page=1&limit=10`, {
      headers: {
        'Authorization': 'Bearer '
      }
    });
  } catch (error) {
    console.log('❌ Empty token test (expected failure)');
    console.log('Status:', error.response?.status);
    console.log('Error:', error.response?.data?.error);
  }
  
  // Step 4: Test with no token
  console.log('\n4. Testing with no token...');
  try {
    await axios.get(`${baseURL}/invoices?page=1&limit=10`);
  } catch (error) {
    console.log('❌ No token test (expected failure)');
    console.log('Status:', error.response?.status);
    console.log('Error:', error.response?.data?.error);
  }
}

testInvoiceEndpoint();