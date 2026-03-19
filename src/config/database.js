const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';
    const conn = await mongoose.connect(mongoUri);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('Database connection failed:', error.message);
    console.log('Server will continue running with limited functionality (hardcoded admin login only)');
    // Don't exit - allow server to run for hardcoded admin login
  }
};

module.exports = connectDB;