const mongoose = require('mongoose');
const { spawn } = require('child_process');
const path = require('path');
const User = require('../models/User');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Order = require('../models/Order');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const { ORDER_STATUS } = require('../config/constants');

const getDashboard = async (req, res) => {
  try {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    // Exclude orders still pending central admin approval (branch admin orders not yet approved by central admin)
    const visibleOrderFilter = {
      $or: [
        { requiresApproval: false },
        { approvalStatus: { $ne: 'pending' } },
        { 'approvals': { $not: { $elemMatch: { approverRole: 'central_admin', status: 'pending' } } } }
      ]
    };

    // Get basic counts
    const [
      totalCustomers,
      activeCustomers,
      totalProducts,
      totalOrders,
      pendingOrders,
      monthlyOrders,
      todayOrders
    ] = await Promise.all([
      Customer.countDocuments(),
      Customer.countDocuments({ isActive: true }),
      Product.countDocuments({ isActive: true }),
      Order.countDocuments(visibleOrderFilter),
      Order.countDocuments({ status: ORDER_STATUS.PENDING_APPROVAL, ...visibleOrderFilter }),
      Order.countDocuments({ createdAt: { $gte: startOfMonth }, ...visibleOrderFilter }),
      Order.countDocuments({ createdAt: { $gte: startOfDay }, ...visibleOrderFilter })
    ]);

    // Get revenue data — monthly revenue + all-time total revenue
    const [revenueData, allTimeRevenueData] = await Promise.all([
      Order.aggregate([
        {
          $match: {
            status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.DRAFT] },
            createdAt: { $gte: startOfMonth },
            ...visibleOrderFilter
          }
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.grandTotal' },
            averageOrderValue: { $avg: '$totals.grandTotal' }
          }
        }
      ]),
      Order.aggregate([
        {
          $match: {
            status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.DRAFT] },
            ...visibleOrderFilter
          }
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.grandTotal' },
            averageOrderValue: { $avg: '$totals.grandTotal' }
          }
        }
      ])
    ]);

    // Get top customers by order value
    const topCustomers = await Order.aggregate([
      {
        $match: {
          status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED] },
          createdAt: { $gte: startOfMonth }
        }
      },
      {
        $group: {
          _id: '$customerId',
          totalOrders: { $sum: 1 },
          totalValue: { $sum: '$totals.grandTotal' }
        }
      },
      {
        $lookup: {
          from: 'customers',
          localField: '_id',
          foreignField: '_id',
          as: 'customer'
        }
      },
      {
        $unwind: '$customer'
      },
      {
        $project: {
          companyName: '$customer.companyName',
          customerCode: '$customer.customerCode',
          totalOrders: 1,
          totalValue: 1
        }
      },
      {
        $sort: { totalValue: -1 }
      },
      {
        $limit: 5
      }
    ]);

    // Get order status distribution — last 90 days only so it matches analytics period
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const orderStatusDistribution = await Order.aggregate([
      {
        $match: { createdAt: { $gte: ninetyDaysAgo } }
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get recent orders (exclude orders pending central admin approval)
    const recentOrders = await Order.find(visibleOrderFilter)
      .populate('customerId', 'companyName customerCode')
      .populate('placedBy', 'firstName lastName')
      .select('orderNumber status totals.grandTotal createdAt')
      .sort({ createdAt: -1 })
      .limit(10);

    const revenue = revenueData[0] || { totalRevenue: 0, averageOrderValue: 0 };
    const allTimeRevenue = allTimeRevenueData[0] || { totalRevenue: 0, averageOrderValue: 0 };

    res.json({
      summary: {
        totalCustomers,
        activeCustomers,
        totalProducts,
        totalOrders,
        pendingOrders,
        monthlyOrders,
        todayOrders,
        monthlyRevenue: revenue.totalRevenue,
        totalRevenue: allTimeRevenue.totalRevenue,
        averageOrderValue: allTimeRevenue.averageOrderValue
      },
      topCustomers,
      orderStatusDistribution,
      recentOrders
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCustomerAnalytics = async (req, res) => {
  try {
    const { period = '30' } = req.query;
    const days = parseInt(period);
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Customer growth over time
    const customerGrowth = await Customer.aggregate([
      {
        $match: { createdAt: { $gte: startDate } }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 }
      }
    ]);

    // Customer onboarding status
    const onboardingStatus = await Customer.aggregate([
      {
        $group: {
          _id: '$onboarding.isCompleted',
          count: { $sum: 1 }
        }
      }
    ]);

    // Customers by location count
    const locationDistribution = await Customer.aggregate([
      {
        $project: {
          companyName: 1,
          locationCount: { $size: '$locations' }
        }
      },
      {
        $group: {
          _id: '$locationCount',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    res.json({
      customerGrowth,
      onboardingStatus,
      locationDistribution
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getOrderAnalytics = async (req, res) => {
  try {
    const { period = '30' } = req.query;
    const days = parseInt(period);
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const visibleOrderFilter = {
      $or: [
        { requiresApproval: false },
        { approvalStatus: { $ne: 'pending' } },
        { 'approvals': { $not: { $elemMatch: { approverRole: 'central_admin', status: 'pending' } } } }
      ]
    };

    // Orders over time
    const orderTrends = await Order.aggregate([
      {
        $match: { createdAt: { $gte: startDate }, ...visibleOrderFilter }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          orderCount: { $sum: 1 },
          totalValue: { $sum: '$totals.grandTotal' }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 }
      }
    ]);

    // Average order processing time
    const processingTimes = await Order.aggregate([
      {
        $match: {
          status: { $in: [ORDER_STATUS.DELIVERED, ORDER_STATUS.SHIPPED] },
          createdAt: { $gte: startDate }
        }
      },
      {
        $project: {
          processingTime: {
            $divide: [
              { $subtract: ['$updatedAt', '$createdAt'] },
              1000 * 60 * 60 * 24 // Convert to days
            ]
          }
        }
      },
      {
        $group: {
          _id: null,
          avgProcessingTime: { $avg: '$processingTime' },
          minProcessingTime: { $min: '$processingTime' },
          maxProcessingTime: { $max: '$processingTime' }
        }
      }
    ]);

    // Orders by customer
    const ordersByCustomer = await Order.aggregate([
      {
        $match: { createdAt: { $gte: startDate } }
      },
      {
        $group: {
          _id: '$customerId',
          orderCount: { $sum: 1 },
          totalValue: { $sum: '$totals.grandTotal' }
        }
      },
      {
        $lookup: {
          from: 'customers',
          localField: '_id',
          foreignField: '_id',
          as: 'customer'
        }
      },
      {
        $unwind: '$customer'
      },
      {
        $project: {
          companyName: '$customer.companyName',
          orderCount: 1,
          totalValue: 1,
          avgOrderValue: { $divide: ['$totalValue', '$orderCount'] }
        }
      },
      {
        $sort: { totalValue: -1 }
      },
      {
        $limit: 10
      }
    ]);

    res.json({
      orderTrends,
      processingTimes: processingTimes[0] || {},
      ordersByCustomer
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getProductAnalytics = async (req, res) => {
  try {
    const { period = '30' } = req.query;
    const days = parseInt(period);
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Top selling products
    const topProducts = await Order.aggregate([
      {
        $match: {
          status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED] },
          createdAt: { $gte: startDate }
        }
      },
      {
        $unwind: '$items'
      },
      {
        $group: {
          _id: '$items.productId',
          totalQuantity: { $sum: '$items.quantity' },
          totalValue: { $sum: '$items.totalAmount' },
          orderCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      {
        $unwind: '$product'
      },
      {
        $project: {
          name: '$product.name',
          sku: '$product.sku',
          totalQuantity: 1,
          totalValue: 1,
          orderCount: 1
        }
      },
      {
        $sort: { totalValue: -1 }
      },
      {
        $limit: 10
      }
    ]);

    // Products by category performance
    const categoryPerformance = await Order.aggregate([
      {
        $match: {
          status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED] },
          createdAt: { $gte: startDate }
        }
      },
      {
        $unwind: '$items'
      },
      {
        $lookup: {
          from: 'products',
          localField: 'items.productId',
          foreignField: '_id',
          as: 'product'
        }
      },
      {
        $unwind: '$product'
      },
      {
        $lookup: {
          from: 'categories',
          localField: 'product.categoryId',
          foreignField: '_id',
          as: 'category'
        }
      },
      {
        $unwind: '$category'
      },
      {
        $group: {
          _id: '$category._id',
          categoryName: { $first: '$category.name' },
          totalQuantity: { $sum: '$items.quantity' },
          totalValue: { $sum: '$items.totalAmount' },
          productCount: { $addToSet: '$product._id' }
        }
      },
      {
        $project: {
          categoryName: 1,
          totalQuantity: 1,
          totalValue: 1,
          uniqueProducts: { $size: '$productCount' }
        }
      },
      {
        $sort: { totalValue: -1 }
      }
    ]);

    res.json({
      topProducts,
      categoryPerformance
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getSystemHealth = async (req, res) => {
  try {
    // Database connection status
    const dbStatus = {
      connected: mongoose.connection.readyState === 1,
      name: mongoose.connection.name,
      host: mongoose.connection.host,
      port: mongoose.connection.port
    };

    // Collection counts
    const collections = await Promise.all([
      { name: 'users', count: await User.countDocuments() },
      { name: 'customers', count: await Customer.countDocuments() },
      { name: 'products', count: await Product.countDocuments() },
      { name: 'orders', count: await Order.countDocuments() },
      { name: 'catalogEntries', count: await CustomerProductCatalog.countDocuments() }
    ]);

    // System info
    const systemInfo = {
      nodeVersion: process.version,
      platform: process.platform,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage()
    };

    res.json({
      database: dbStatus,
      collections,
      system: systemInfo,
      timestamp: new Date()
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const bulkOperations = async (req, res) => {
  try {
    const { operation, entityType, filters, updates } = req.body;

    let result = {};

    switch (entityType) {
      case 'customers':
        if (operation === 'update') {
          result = await Customer.updateMany(filters, updates);
        } else if (operation === 'deactivate') {
          result = await Customer.updateMany(filters, { isActive: false });
        }
        break;

      case 'products':
        if (operation === 'update') {
          result = await Product.updateMany(filters, updates);
        } else if (operation === 'deactivate') {
          result = await Product.updateMany(filters, { isActive: false });
        }
        break;

      case 'orders':
        if (operation === 'update_status') {
          result = await Order.updateMany(filters, { status: updates.status });
        }
        break;

      default:
        return res.status(400).json({ error: 'Invalid entity type' });
    }

    res.json({
      message: 'Bulk operation completed',
      operation,
      entityType,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const ALLOWED_SCRIPTS = [
  'seedDemoReadyData.js',
  'seedBasicData.js',
  'clearData.js',
  'createAdminUser.js',
  'migrateVendorRateCards.js',
];

const runScript = (req, res) => {
  const { script } = req.body;

  if (!script || !ALLOWED_SCRIPTS.includes(script)) {
    return res.status(400).json({ error: 'Script not allowed or not found.' });
  }

  const scriptPath = path.resolve(__dirname, '../../scripts', script);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  const child = spawn(process.execPath, [scriptPath], {
    env: { ...process.env },
    cwd: path.resolve(__dirname, '../..'),
  });

  child.stdout.on('data', (chunk) => send({ type: 'stdout', text: chunk.toString() }));
  child.stderr.on('data', (chunk) => send({ type: 'stderr', text: chunk.toString() }));
  child.on('close', (code) => {
    send({ type: 'exit', code });
    res.end();
  });

  req.on('close', () => child.kill());
};

module.exports = {
  getDashboard,
  getCustomerAnalytics,
  getOrderAnalytics,
  getProductAnalytics,
  getSystemHealth,
  bulkOperations,
  runScript
};