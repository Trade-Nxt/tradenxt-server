require('dotenv').config({ path: require('path').resolve(__dirname, '..', `.env.${process.env.NODE_ENV || 'local'}`) });
const mongoose = require('mongoose');

const email = process.argv[2];
if (!email) {
  console.error('Usage: node scripts/deleteAdminMongoUser.js <email>');
  process.exit(1);
}

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const result = await mongoose.connection.collection('users').deleteOne({ email: email.toLowerCase().trim() });
  if (result.deletedCount === 1) {
    console.log(`✓ Deleted MongoDB user: ${email}`);
  } else {
    console.log(`No MongoDB user found with email: ${email}`);
  }
  mongoose.connection.close();
}).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
