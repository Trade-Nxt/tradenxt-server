const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');

let mongoServer;
let adminToken;
let customerToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  await mongoose.connect(mongoUri);

  // Create admin user
  const adminUser = new User({
    email: 'admin@tradenxt.com',
    password: 'password123',
    firstName: 'Admin',
    lastName: 'User',
    role: 'super_admin'
  });
  await adminUser.save();

  // Create customer user
  const customerUser = new User({
    email: 'customer@test.com',
    password: 'password123',
    firstName: 'Customer',
    lastName: 'User',
    role: 'purchaser'
  });
  await customerUser.save();

  // Get tokens
  const adminLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({
      email: 'admin@tradenxt.com',
      password: 'password123'
    });
  adminToken = adminLogin.body.accessToken;

  const customerLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({
      email: 'customer@test.com',
      password: 'password123'
    });
  customerToken = customerLogin.body.accessToken;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Admin Panel', () => {
  test('should get dashboard data for admin', async () => {
    const response = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.summary).toBeDefined();
    expect(response.body.summary.totalCustomers).toBeDefined();
    expect(response.body.summary.totalProducts).toBeDefined();
    expect(response.body.summary.totalOrders).toBeDefined();
    expect(response.body.topCustomers).toBeDefined();
    expect(response.body.orderStatusDistribution).toBeDefined();
    expect(response.body.recentOrders).toBeDefined();
  });

  test('should get customer analytics', async () => {
    const response = await request(app)
      .get('/api/v1/admin/analytics/customers?period=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.customerGrowth).toBeDefined();
    expect(response.body.onboardingStatus).toBeDefined();
    expect(response.body.locationDistribution).toBeDefined();
  });

  test('should get order analytics', async () => {
    const response = await request(app)
      .get('/api/v1/admin/analytics/orders?period=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.orderTrends).toBeDefined();
    expect(response.body.processingTimes).toBeDefined();
    expect(response.body.ordersByCustomer).toBeDefined();
  });

  test('should get product analytics', async () => {
    const response = await request(app)
      .get('/api/v1/admin/analytics/products?period=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.topProducts).toBeDefined();
    expect(response.body.categoryPerformance).toBeDefined();
  });

  test('should get system health status', async () => {
    const response = await request(app)
      .get('/api/v1/admin/system/health')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.database).toBeDefined();
    expect(response.body.collections).toBeDefined();
    expect(response.body.system).toBeDefined();
    expect(response.body.database.connected).toBe(true);
  });

  test('should deny access to non-admin users', async () => {
    await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  test('should generate sales report', async () => {
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const endDate = new Date().toISOString();

    const response = await request(app)
      .get(`/api/v1/reports/sales?startDate=${startDate}&endDate=${endDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.message).toBe('Sales report generated successfully');
    expect(response.body.report).toBeDefined();
    expect(response.body.report.summary).toBeDefined();
    expect(response.body.report.period).toBeDefined();
  });

  test('should generate customer report', async () => {
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const endDate = new Date().toISOString();

    const response = await request(app)
      .get(`/api/v1/reports/customers?startDate=${startDate}&endDate=${endDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.message).toBe('Customer report generated successfully');
    expect(response.body.report).toBeDefined();
  });

  test('should generate inventory report', async () => {
    const response = await request(app)
      .get('/api/v1/reports/inventory')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.message).toBe('Inventory report generated successfully');
    expect(response.body.report).toBeDefined();
    expect(response.body.report.stockStatusDistribution).toBeDefined();
  });

  test('should require date parameters for time-based reports', async () => {
    await request(app)
      .get('/api/v1/reports/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  test('should perform bulk operations', async () => {
    // Create test customer first
    const customer = new Customer({
      companyName: 'Test Company',
      gstNumber: '29ABCDE1234F1Z5',
      panNumber: 'ABCDE1234F',
      contactDetails: {
        primaryContact: 'John Doe',
        email: 'john@testcompany.com',
        phone: '9876543210'
      },
      addresses: {
        billing: {
          street: '123 Test Street',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        }
      }
    });
    await customer.save();

    const bulkData = {
      operation: 'update',
      entityType: 'customers',
      filters: { _id: customer._id },
      updates: { 'settings.approvalRequired': false }
    };

    const response = await request(app)
      .post('/api/v1/admin/bulk-operations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(bulkData)
      .expect(200);

    expect(response.body.message).toBe('Bulk operation completed');
    expect(response.body.modifiedCount).toBe(1);
  });
});

