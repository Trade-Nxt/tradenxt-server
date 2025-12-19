const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');

let mongoServer;
let adminToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  await mongoose.connect(mongoUri);

  // Create admin user for testing
  const adminUser = new User({
    email: 'admin@tradenxt.com',
    password: 'password123',
    firstName: 'Admin',
    lastName: 'User',
    role: 'super_admin'
  });
  await adminUser.save();

  // Get admin token
  const loginResponse = await request(app)
    .post('/api/v1/auth/login')
    .send({
      email: 'admin@tradenxt.com',
      password: 'password123'
    });
  
  adminToken = loginResponse.body.accessToken;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await Customer.deleteMany({});
});

describe('Customer Management', () => {
  const customerData = {
    companyName: 'Test Company Ltd',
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
  };

  test('should create customer successfully', async () => {
    const response = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(customerData)
      .expect(201);

    expect(response.body.message).toBe('Customer created successfully');
    expect(response.body.customer.customerCode).toMatch(/^CUST\d{3}$/);
    expect(response.body.customer.companyName).toBe(customerData.companyName);
  });

  test('should reject invalid GST number', async () => {
    const invalidData = {
      ...customerData,
      gstNumber: 'INVALID_GST'
    };

    const response = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(invalidData)
      .expect(400);

    expect(response.body.error).toBe('Validation failed');
  });

  test('should get customers list', async () => {
    // Create a customer first
    const customer = new Customer(customerData);
    await customer.save();

    const response = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.customers).toHaveLength(1);
    expect(response.body.customers[0].companyName).toBe(customerData.companyName);
    expect(response.body.pagination).toBeDefined();
  });

  test('should add location to customer', async () => {
    const customer = new Customer(customerData);
    await customer.save();

    const locationData = {
      name: 'Main Warehouse',
      type: 'warehouse',
      address: {
        street: '456 Warehouse St',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001'
      },
      monthlyBudget: 100000
    };

    const response = await request(app)
      .post(`/api/v1/customers/${customer._id}/locations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send(locationData)
      .expect(200);

    expect(response.body.message).toBe('Location added successfully');
    expect(response.body.location.name).toBe(locationData.name);
  });

  test('should complete onboarding step', async () => {
    const customer = new Customer(customerData);
    await customer.save();

    const response = await request(app)
      .post(`/api/v1/customers/${customer._id}/onboarding/complete-step`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stepNumber: 1 })
      .expect(200);

    expect(response.body.message).toBe('Onboarding step completed');
    expect(response.body.onboarding.currentStep).toBe(2);
  });

  test('should require authentication', async () => {
    await request(app)
      .get('/api/v1/customers')
      .expect(401);
  });

  test('should require admin role for customer creation', async () => {
    // Create non-admin user
    const user = new User({
      email: 'user@test.com',
      password: 'password123',
      firstName: 'Test',
      lastName: 'User',
      role: 'purchaser'
    });
    await user.save();

    const loginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'user@test.com',
        password: 'password123'
      });

    await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${loginResponse.body.accessToken}`)
      .send(customerData)
      .expect(403);
  });
});

