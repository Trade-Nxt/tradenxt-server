const axios = require('axios');

async function testBranchAdminPricing() {
  console.log('\n========== BRANCH ADMIN PRICING TEST ==========\n');
  
  try {
    // Login as branch admin
    const login = await axios.post('http://localhost:5000/api/v1/auth/login', {
      email: 'purchaser@abcmfg.com',
      password: 'Purchaser123!'
    });
    const token = login.data.accessToken;
    console.log('✅ Logged in as:', login.data.user.role, '/', login.data.user.userType);
    
    // Get products
    const products = await axios.get('http://localhost:5000/api/v1/products', {
      headers: { Authorization: 'Bearer ' + token }
    });
    
    const p = products.data.products[0];
    console.log('\nProduct:', p?.name);
    console.log('Has pricing:', !!p?.pricing);
    console.log('Has price:', !!p?.price);
    console.log('Has basePrice:', !!p?.basePrice);
    console.log('Has mrp:', !!p?.mrp);
    
    if (!p?.pricing && !p?.price && !p?.basePrice && !p?.mrp) {
      console.log('\n✅ SUCCESS: Pricing is hidden for branch admin!');
    } else {
      console.log('\n❌ FAIL: Pricing is visible for branch admin!');
    }
    
    // Now test with central admin
    const centralLogin = await axios.post('http://localhost:5000/api/v1/auth/login', {
      email: 'rajesh@abcmfg.com',
      password: 'Customer123!'
    });
    const centralToken = centralLogin.data.accessToken;
    console.log('\n✅ Logged in as:', centralLogin.data.user.role, '/', centralLogin.data.user.userType);
    
    const centralProducts = await axios.get('http://localhost:5000/api/v1/products', {
      headers: { Authorization: 'Bearer ' + centralToken }
    });
    
    const cp = centralProducts.data.products[0];
    console.log('\nProduct:', cp?.name);
    console.log('Has pricing:', !!cp?.pricing);
    console.log('Has price:', !!cp?.price);
    console.log('Has basePrice:', !!cp?.basePrice);
    console.log('Has mrp:', !!cp?.mrp);
    
    if (cp?.pricing || cp?.price || cp?.basePrice || cp?.mrp) {
      console.log('\n✅ SUCCESS: Pricing is visible for central admin!');
    } else {
      console.log('\n❌ FAIL: Pricing is hidden for central admin!');
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  }
  
  console.log('\n========== TEST COMPLETE ==========\n');
}

testBranchAdminPricing();
