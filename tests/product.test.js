const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');

let mongoServer;
let adminToken;
let categoryId;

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

  // Get admin token
  const loginResponse = await request(app)
    .post('/api/v1/auth/login')
    .send({
      email: 'admin@tradenxt.com',
      password: 'password123'
    });
  
  adminToken = loginResponse.body.accessToken;

  // Create test category
  const category = new Category({
    name: 'Electronics',
    description: 'Electronic products'
  });
  await category.save();
  categoryId = category._id;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await Product.deleteMany({});
});

describe('Product Management', () => {
  const productData = {
    name: 'Test Product',
    description: 'A test product for testing',
    shortDescription: 'Test product',
    categoryId: null, // Will be set in tests
    brand: 'TestBrand',
    specifications: [
      { name: 'Color', value: 'Blue', unit: '' },
      { name: 'Weight', value: '1.5', unit: 'kg' }
    ],
    pricing: {
      basePrice: 100,
      mrp: 120,
      gstRate: 18,
      hsnCode: '8517'
    },
    inventory: {
      unit: 'piece',
      minOrderQty: 1,
      maxOrderQty: 100,
      stockStatus: 'in_stock'
    },
    tags: ['electronics', 'test']
  };

  beforeEach(() => {
    productData.categoryId = categoryId.toString();
  });

  test('should create product successfully', async () => {
    const response = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(productData)
      .expect(201);

    expect(response.body.message).toBe('Product created successfully');
    expect(response.body.product.name).toBe(productData.name);
    expect(response.body.product.sku).toMatch(/^CAT1\d{4}$/);
  });

  test('should get products list with pagination', async () => {
    // Create test products
    const product1 = new Product({ ...productData, name: 'Product 1' });
    const product2 = new Product({ ...productData, name: 'Product 2' });
    await product1.save();
    await product2.save();

    const response = await request(app)
      .get('/api/v1/products?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.products).toHaveLength(2);
    expect(response.body.pagination).toBeDefined();
    expect(response.body.pagination.total).toBe(2);
  });

  test('should search products by text', async () => {
    const product = new Product({ ...productData, name: 'Smartphone' });
    await product.save();

    const response = await request(app)
      .get('/api/v1/products/search?q=smartphone')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.products).toHaveLength(1);
    expect(response.body.products[0].name).toBe('Smartphone');
  });

  test('should filter products by category', async () => {
    const product = new Product(productData);
    await product.save();

    const response = await request(app)
      .get(`/api/v1/products?categoryId=${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.products).toHaveLength(1);
    expect(response.body.products[0].categoryId._id).toBe(categoryId.toString());
  });

  test('should update product successfully', async () => {
    const product = new Product(productData);
    await product.save();

    const updateData = { name: 'Updated Product Name' };

    const response = await request(app)
      .put(`/api/v1/products/${product._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send(updateData)
      .expect(200);

    expect(response.body.product.name).toBe('Updated Product Name');
  });

  test('should require admin role for product creation', async () => {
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
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${loginResponse.body.accessToken}`)
      .send(productData)
      .expect(403);
  });

  test('should validate required fields', async () => {
    const invalidData = { name: 'Test' }; // Missing required fields

    const response = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(invalidData)
      .expect(400);

    expect(response.body.error).toBe('Validation failed');
  });

  test('should handle bulk upload', async () => {
    const bulkData = {
      products: [
        { ...productData, name: 'Bulk Product 1' },
        { ...productData, name: 'Bulk Product 2' }
      ]
    };

    const response = await request(app)
      .post('/api/v1/products/bulk-upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(bulkData)
      .expect(200);

    expect(response.body.results.success).toHaveLength(2);
    expect(response.body.results.errors).toHaveLength(0);
  });
});

