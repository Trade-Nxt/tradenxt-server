const mongoose = require('mongoose');

async function testDatabaseConnection() {
  try {
    console.log('🔍 Testing TradeNXT Database Connection (No Auth)...');
    
    // Simple MongoDB URI without authentication
    const mongoUri = 'mongodb://localhost:27017/tradenxt';
    console.log('📍 Connecting to:', mongoUri);
    
    const conn = await mongoose.connect(mongoUri);
    
    console.log('✅ Database connected successfully!');
    console.log('🏠 Host:', conn.connection.host);
    console.log('🗄️  Database:', conn.connection.name);
    console.log('🔗 Ready state:', conn.connection.readyState === 1 ? 'Connected' : 'Not Connected');
    
    // Test database operations
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('📚 Collections found:', collections.length);
    
    if (collections.length > 0) {
      console.log('📋 Collection names:', collections.map(c => c.name).join(', '));
    }
    
    // Test write operation
    const testCollection = mongoose.connection.db.collection('connection_test');
    await testCollection.insertOne({ 
      test: true, 
      timestamp: new Date(),
      message: 'TradeNXT DB Connection Test' 
    });
    console.log('✍️  Write test: SUCCESS');
    
    // Test read operation
    const testDoc = await testCollection.findOne({ test: true });
    console.log('📖 Read test: SUCCESS');
    
    // Cleanup
    await testCollection.deleteOne({ test: true });
    console.log('🧹 Cleanup: SUCCESS');
    
    await mongoose.connection.close();
    console.log('🔒 Connection closed successfully');
    console.log('\n🎉 All database tests passed!');
    
  } catch (error) {
    console.error('❌ Database connection failed:');
    console.error('Error:', error.message);
    process.exit(1);
  }
}

testDatabaseConnection();