const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const Catalog = require('../src/models/Catalog');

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
  await Catalog.deleteMany({});
});

describe('Catalog Management', () => {
  const catalogData = {
    name: 'Test Catalog',
    customerId: null, // Will be set in tests
    type: 'custom',
    settings: {
      showPrices: true,
      allowOrdering: true,
      showStock: true
    }
  };

  beforeEach(() => {
    catalogData.customerId = customerId.toString();
  });

  test('should create catalog successfully', async () => {
    const response = await request(app)
      .post('/api/v1/catalogs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(catalogData)
      .expect(201);

    expect(response.body.message).toBe('Catalog created successfully');
    expect(response.body.catalog.name).toBe(catalogData.name);
    expect(response.body.catalog.code).toMatch(/^CAT\d{3}$/);
  });

  test('should get catalogs list', async () => {
    const catalog = new Catalog({
      ...catalogData,
      createdBy: new mongoose.Types.ObjectId()
    });
    await catalog.save();

    const response = await request(app)
      .get('/api/v1/catalogs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.catalogs).toHaveLength(1);
    expect(response.body.catalogs[0].name).toBe(catalogData.name);
  });

  test('should add products to catalog', async () => {
    const catalog = new Catalog({
      ...catalogData,
      createdBy: new mongoose.Types.ObjectId()
    });
    await catalog.save();

    const response = await request(app)
      .post(`/api/v1/catalogs/${catalog._id}/products`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productIds: [productId.toString()],
        locationIds: []
      })
      .expect(200);

    expect(response.body.message).toBe('Products added to catalog successfully');
    expect(response.body.addedCount).toBe(1);
  });

  test('should get customer catalog', async () => {
    // Create catalog with products
    const catalog = new Catalog({
      ...catalogData,
      createdBy: new mongoose.Types.ObjectId(),
      products: [{
        productId: productId,
        isVisible: true,
        displayOrder: 1
      }]
    });
    await catalog.save();

    const response = await request(app)
      .get('/api/v1/catalogs/my-catalog')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(response.body.products).toHaveLength(1);
    expect(response.body.catalog.name).toBe(catalogData.name);
  });

  test('should get customer catalog categories', async () => {
    // Create catalog with categories
    const catalog = new Catalog({
      ...catalogData,
      createdBy: new mongoose.Types.ObjectId(),
      categories: [{
        categoryId: categoryId,
        isEnabled: true,
        displayOrder: 1
      }]
    });
    await catalog.save();

    const response = await request(app)
      .get('/api/v1/catalogs/my-categories')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(response.body.categories).toHaveLength(1);
    expect(response.body.categories[0].name).toBe('Electronics');
  });

  test('should remove product from catalog', async () => {
    const catalog = new Catalog({
      ...catalogData,
      createdBy: new mongoose.Types.ObjectId(),
      products: [{
        productId: productId,
        isVisible: true
      }]
    });
    await catalog.save();

    const response = await request(app)
      .delete(`/api/v1/catalogs/${catalog._id}/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.message).toBe('Product removed from catalog successfully');
  });

  test('should require admin role for catalog creation', async () => {
    await request(app)
      .post('/api/v1/catalogs')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(catalogData)
      .expect(403);
  });

  test('should return 404 for customer without catalog', async () => {
    await request(app)
      .get('/api/v1/catalogs/my-catalog')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(404);
  });
});

