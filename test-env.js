require('dotenv').config();

console.log('🔍 Environment Variables Check:');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('PORT:', process.env.PORT);
console.log('MONGODB_URI:', process.env.MONGODB_URI);
console.log('JWT_SECRET:', process.env.JWT_SECRET ? '✅ Set' : '❌ Missing');
console.log('JWT_REFRESH_SECRET:', process.env.JWT_REFRESH_SECRET ? '✅ Set' : '❌ Missing');
console.log('JWT_EXPIRES_IN:', process.env.JWT_EXPIRES_IN);
console.log('JWT_REFRESH_EXPIRES_IN:', process.env.JWT_REFRESH_EXPIRES_IN);

// Test JWT token generation
try {
  const jwt = require('jsonwebtoken');
  const testToken = jwt.sign({ id: 'test' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  console.log('JWT Generation Test: ✅ Success');
} catch (error) {
  console.log('JWT Generation Test: ❌ Failed -', error.message);
}