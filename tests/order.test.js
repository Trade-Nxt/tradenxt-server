const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const PriceList = require('../src/models/PriceList');
const Order = require('../src/models/Order');

let mongoServer;
let adminToken;
let customerToken;
let approverToken;
let customerId;
let locationId;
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
    },
    locations: [{
      name: 'Main Office',
      type: 'office',
      address: {
        street: '123 Office Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      monthlyBudget: 50000
    }],
    settings: {
      approvalRequired: true,
      autoApprovalLimit: 10000,
      maxOrderValue: 100000
    }
  });
  await customer.save();
  customerId = customer._id;
  locationId = customer.locations[0]._id;

  // Create customer users
  const customerUser = new User({
    email: 'customer@test.com',
    password: 'password123',
    firstName: 'Customer',
    lastName: 'User',
    role: 'purchaser',
    customerId: customer._id,
    locationAccess: [{ locationId: locationId, permissions: ['view', 'order'] }]
  });
  await customerUser.save();

  const approverUser = new User({
    email: 'approver@test.com',
    password: 'password123',
    firstName: 'Approver',
    lastName: 'User',
    role: 'approver',
    customerId: customer._id,
    approvalLimits: {
      maxOrderValue: 50000,
      requiresSecondaryApproval: false
    }
  });
  await approverUser.save();

  // Create category and product
  const category = new Category({
    name: 'Electronics',
    description: 'Electronic products'
  });
  await category.save();

  const product = new Product({
    name: 'Test Product',
    categoryId: category._id,
    pricing: {
      basePrice: 1000,
      gstRate: 18,
      hsnCode: '8517'
    },
    inventory: {
      unit: 'piece'
    }
  });
  await product.save();
  productId = product._id;

  // Create price list
  const priceList = new PriceList({
    name: 'Test Price List',
    customerId: customer._id,
    prices: [{
      productId: product._id,
      customPrice: 800,
      minQty: 1
    }],
    createdBy: adminUser._id
  });
  await priceList.save();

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

  const approverLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({
      email: 'approver@test.com',
      password: 'password123'
    });
  approverToken = approverLogin.body.accessToken;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await Order.deleteMany({});
});

describe('Order Management', () => {
  const orderData = {
    items: [{
      productId: null, // Will be set in tests
      quantity: 5
    }],
    locationId: null, // Will be set in tests
    deliveryAddress: {
      street: '456 Delivery Street',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400002'
    },
    purchaseOrderNumber: 'PO-2024-001',
    expectedDeliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
  };

  beforeEach(() => {
    orderData.items[0].productId = productId.toString();
    orderData.locationId = locationId.toString();
  });

  test('should create order successfully', async () => {
    const response = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(orderData)
      .expect(201);

    expect(response.body.message).toBe('Order created successfully');
    expect(response.body.order.orderNumber).toMatch(/^ORD-\d{4}-\d{4}$/);
    expect(response.body.order.status).toBe('pending_approval'); // Should require approval
    expect(response.body.order.items).toHaveLength(1);
  });

  test('should create order without approval for small amounts', async () => {
    // Create order with small quantity (under auto-approval limit)
    const smallOrderData = {
      ...orderData,
      items: [{ productId: productId.toString(), quantity: 1 }] // 800 * 1 = 800 (under 10000 limit)
    };

    const response = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(smallOrderData)
      .expect(201);

    expect(response.body.order.status).toBe('approved'); // Should auto-approve
    expect(response.body.order.approvals).toHaveLength(0);
  });

  test('should get orders list with role-based filtering', async () => {
    // Create test order
    const order = new Order({
      customerId,
      locationId,
      placedBy: new mongoose.Types.ObjectId(),
      items: [{
        productId,
        sku: 'TEST001',
        name: 'Test Product',
        quantity: 1,
        unitPrice: 800,
        taxableAmount: 800,
        gstRate: 18,
        gstAmount: 144,
        totalAmount: 944
      }],
      totals: {
        subtotal: 800,
        taxableAmount: 800,
        gstTotal: 144,
        grandTotal: 944
      },
      deliveryDetails: { address: orderData.deliveryAddress }
    });
    await order.save();

    const response = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(response.body.orders).toHaveLength(1);
    expect(response.body.orders[0].customerId._id).toBe(customerId.toString());
  });

  test('should approve order successfully', async () => {
    // Create order that requires approval
    const response = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(orderData);

    const orderId = response.body.order._id;

    const approvalResponse = await request(app)
      .post(`/api/v1/orders/${orderId}/approve`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ comments: 'Approved for processing' })
      .expect(200);

    expect(approvalResponse.body.success).toBe(true);
    expect(approvalResponse.body.orderStatus).toBe('approved');
  });

  test('should reject order with comments', async () => {
    // Create order that requires approval
    const response = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(orderData);

    const orderId = response.body.order._id;

    const rejectionResponse = await request(app)
      .post(`/api/v1/orders/${orderId}/reject`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ comments: 'Budget exceeded, please revise' })
      .expect(200);

    expect(rejectionResponse.body.success).toBe(true);
    expect(rejectionResponse.body.orderStatus).toBe('rejected');
  });

  test('should update order status by admin', async () => {
    // Create and approve order first
    const order = new Order({
      customerId,
      locationId,
      placedBy: new mongoose.Types.ObjectId(),
      items: [{
        productId,
        sku: 'TEST001',
        name: 'Test Product',
        quantity: 1,
        unitPrice: 800,
        taxableAmount: 800,
        gstRate: 18,
        gstAmount: 144,
        totalAmount: 944
      }],
      totals: {
        subtotal: 800,
        taxableAmount: 800,
        gstTotal: 144,
        grandTotal: 944
      },
      deliveryDetails: { address: orderData.deliveryAddress },
      status: 'approved'
    });
    await order.save();

    const response = await request(app)
      .put(`/api/v1/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ 
        status: 'processing',
        comments: 'Order processing started'
      })
      .expect(200);

    expect(response.body.message).toBe('Order status updated successfully');
    expect(response.body.order.status).toBe('processing');
  });

  test('should assign vendor to order', async () => {
    const order = new Order({
      customerId,
      locationId,
      placedBy: new mongoose.Types.ObjectId(),
      items: [{
        productId,
        sku: 'TEST001',
        name: 'Test Product',
        quantity: 1,
        unitPrice: 800,
        taxableAmount: 800,
        gstRate: 18,
        gstAmount: 144,
        totalAmount: 944
      }],
      totals: {
        subtotal: 800,
        taxableAmount: 800,
        gstTotal: 144,
        grandTotal: 944
      },
      deliveryDetails: { address: orderData.deliveryAddress },
      status: 'approved'
    });
    await order.save();

    const vendorData = {
      vendorName: 'Test Vendor Ltd',
      itemIds: [order.items[0]._id.toString()],
      expectedDelivery: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString()
    };

    const response = await request(app)
      .post(`/api/v1/orders/${order._id}/assign-vendor`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send(vendorData)
      .expect(200);

    expect(response.body.message).toBe('Vendor assigned successfully');
    expect(response.body.vendorAssignment.vendorName).toBe('Test Vendor Ltd');
  });

  test('should cancel order with reason', async () => {
    const order = new Order({
      customerId,
      locationId,
      placedBy: new mongoose.Types.ObjectId(),
      items: [{
        productId,
        sku: 'TEST001',
        name: 'Test Product',
        quantity: 1,
        unitPrice: 800,
        taxableAmount: 800,
        gstRate: 18,
        gstAmount: 144,
        totalAmount: 944
      }],
      totals: {
        subtotal: 800,
        taxableAmount: 800,
        gstTotal: 144,
        grandTotal: 944
      },
      deliveryDetails: { address: orderData.deliveryAddress },
      status: 'approved'
    });
    await order.save();

    const response = await request(app)
      .delete(`/api/v1/orders/${order._id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Requirements changed' })
      .expect(200);

    expect(response.body.message).toBe('Order cancelled successfully');
    expect(response.body.order.status).toBe('cancelled');
  });

  test('should check budget constraints', async () => {
    // Create large order that exceeds budget
    const largeOrderData = {
      ...orderData,
      items: [{ productId: productId.toString(), quantity: 100 }] // 800 * 100 = 80000 (exceeds 50000 budget)
    };

    const response = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(largeOrderData)
      .expect(201);

    expect(response.body.order.budgetCheck.isWithinBudget).toBe(false);
    expect(response.body.order.budgetCheck.exceedsBy).toBeGreaterThan(0);
  });

  test('should require proper authorization for order actions', async () => {
    // Try to create order without proper role
    await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`) // Admin can't create customer orders
      .send(orderData)
      .expect(403);
  });
});

