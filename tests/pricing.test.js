const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const PriceList = require('../src/models/PriceList');

let mongoServer;
let adminToken;
let customerToken;
let customerId;
let categoryId;
let productId;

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

  // Create customer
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
  customerId = customer._id;

  // Create customer user
  const customerUser = new User({
    email: 'customer@test.com',
    password: 'password123',
    firstName: 'Customer',
    lastName: 'User',
    role: 'customer_admin',
    customerId: customer._id
  });
  await customerUser.save();

  // Create category and product
  const category = new Category({
    name: 'Electronics',
    description: 'Electronic products'
  });
  await category.save();
  categoryId = category._id;

  const product = new Product({
    name: 'Test Product',
    categoryId: category._id,
    pricing: {
      basePrice: 100,
      gstRate: 18,
      hsnCode: '8517'
    },
    inventory: {
      unit: 'piece'
    }
  });
  await product.save();
  productId = product._id;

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

beforeEach(async () => {
  await PriceList.deleteMany({});
});

describe('Pricing System', () => {
  const priceListData = {
    name: 'Test Price List',
    customerId: null, // Will be set in tests
    type: 'customer_specific',
    priority: 1,
    prices: [{
      productId: null, // Will be set in tests
      customPrice: 80,
      minQty: 1,
      maxQty: 100
    }],
    categoryPricing: [{
      categoryId: null, // Will be set in tests
      discountPercent: 10,
      minQty: 1
    }],
    volumeSlabs: [{
      minValue: 1000,
      maxValue: 5000,
      discountPercent: 5
    }]
  };

  beforeEach(() => {
    priceListData.customerId = customerId.toString();
    priceListData.prices[0].productId = productId.toString();
    priceListData.categoryPricing[0].categoryId = categoryId.toString();
  });

  test('should create price list successfully', async () => {
    const response = await request(app)
      .post('/api/v1/pricing')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(priceListData)
      .expect(201);

    expect(response.body.message).toBe('Price list created successfully');
    expect(response.body.priceList.name).toBe(priceListData.name);
    expect(response.body.priceList.code).toMatch(/^PL\d{3}$/);
  });

  test('should get price lists', async () => {
    const priceList = new PriceList({
      ...priceListData,
      createdBy: new mongoose.Types.ObjectId()
    });
    await priceList.save();

    const response = await request(app)
      .get('/api/v1/pricing')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.priceLists).toHaveLength(1);
    expect(response.body.priceLists[0].name).toBe(priceListData.name);
  });

  test('should calculate pricing for single product', async () => {
    // Create price list
    const priceList = new PriceList({
      ...priceListData,
      createdBy: new mongoose.Types.ObjectId()
    });
    await priceList.save();

    const response = await request(app)
      .post('/api/v1/pricing/calculate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{
          productId: productId.toString(),
          quantity: 5
        }]
      })
      .expect(200);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].unitPrice).toBe(80); // Custom price
    expect(response.body.items[0].gstRate).toBe(18);
    expect(response.body.summary).toBeDefined();
  });

  test('should calculate bulk pricing with volume discounts', async () => {
    // Create price list with volume discounts
    const priceList = new PriceList({
      ...priceListData,
      createdBy: new mongoose.Types.ObjectId()
    });
    await priceList.save();

    const response = await request(app)
      .post('/api/v1/pricing/calculate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{
          productId: productId.toString(),
          quantity: 15 // This should trigger volume discount
        }]
      })
      .expect(200);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].volumeDiscount).toBeGreaterThan(0);
    expect(response.body.summary.orderLevelDiscount).toBeGreaterThan(0);
  });

  test('should get customer pricing for products', async () => {
    // Create price list
    const priceList = new PriceList({
      ...priceListData,
      createdBy: new mongoose.Types.ObjectId()
    });
    await priceList.save();

    const response = await request(app)
      .get(`/api/v1/pricing/my-prices?productIds=${productId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(response.body.pricing[productId]).toBeDefined();
    expect(response.body.pricing[productId].unitPrice).toBe(80);
  });

  test('should handle bulk pricing upload', async () => {
    // Create price list first
    const priceList = new PriceList({
      name: 'Bulk Test Price List',
      customerId,
      createdBy: new mongoose.Types.ObjectId()
    });
    await priceList.save();

    const bulkData = {
      priceListId: priceList._id.toString(),
      prices: [{
        productId: productId.toString(),
        customPrice: 75,
        minQty: 1,
        maxQty: 50
      }]
    };

    const response = await request(app)
      .post('/api/v1/pricing/bulk-upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(bulkData)
      .expect(200);

    expect(response.body.results.success).toHaveLength(1);
    expect(response.body.results.errors).toHaveLength(0);
  });

  test('should validate pricing data', async () => {
    const invalidData = {
      name: 'Invalid Price List',
      customerId: customerId.toString(),
      prices: [{
        productId: 'invalid-id',
        customPrice: -10 // Invalid negative price
      }]
    };

    const response = await request(app)
      .post('/api/v1/pricing/validate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(invalidData)
      .expect(200);

    expect(response.body.isValid).toBe(false);
    expect(response.body.errors.length).toBeGreaterThan(0);
  });

  test('should apply category-level pricing when no product-specific price', async () => {
    // Create price list with only category pricing
    const priceList = new PriceList({
      name: 'Category Price List',
      customerId,
      categoryPricing: [{
        categoryId,
        discountPercent: 15,
        minQty: 1
      }],
      createdBy: new mongoose.Types.ObjectId()
    });
    await priceList.save();

    const response = await request(app)
      .post('/api/v1/pricing/calculate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{
          productId: productId.toString(),
          quantity: 1
        }]
      })
      .expect(200);

    expect(response.body.items[0].unitPrice).toBe(85); // 100 - 15% = 85
  });

  test('should require admin role for price list creation', async () => {
    await request(app)
      .post('/api/v1/pricing')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(priceListData)
      .expect(403);
  });

  test('should handle missing price list gracefully', async () => {
    // No price list created, should return base price
    const response = await request(app)
      .post('/api/v1/pricing/calculate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{
          productId: productId.toString(),
          quantity: 1
        }]
      })
      .expect(200);

    expect(response.body.items[0].unitPrice).toBe(100); // Base price
    expect(response.body.items[0].priceListCode).toBeNull();
  });
});

