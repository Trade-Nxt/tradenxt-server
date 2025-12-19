const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const { ORDER_STATUS } = require('../config/constants');

class ReportService {
  static async generateSalesReport(startDate, endDate, customerId = null) {
    try {
      const matchQuery = {
        status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.DRAFT] },
        createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
      };

      if (customerId) {
        matchQuery.customerId = customerId;
      }

      const salesData = await Order.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: '$totals.grandTotal' },
            totalTax: { $sum: '$totals.gstTotal' },
            averageOrderValue: { $avg: '$totals.grandTotal' }
          }
        }
      ]);

      const dailySales = await Order.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' }
            },
            orderCount: { $sum: 1 },
            revenue: { $sum: '$totals.grandTotal' }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ]);

      const topProducts = await Order.aggregate([
        { $match: matchQuery },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productId',
            totalQuantity: { $sum: '$items.quantity' },
            totalRevenue: { $sum: '$items.totalAmount' }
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
        { $unwind: '$product' },
        {
          $project: {
            name: '$product.name',
            sku: '$product.sku',
            totalQuantity: 1,
            totalRevenue: 1
          }
        },
        { $sort: { totalRevenue: -1 } },
        { $limit: 10 }
      ]);

      return {
        summary: salesData[0] || {
          totalOrders: 0,
          totalRevenue: 0,
          totalTax: 0,
          averageOrderValue: 0
        },
        dailySales,
        topProducts,
        period: { startDate, endDate }
      };

    } catch (error) {
      throw new Error(`Sales report generation failed: ${error.message}`);
    }
  }

  static async generateCustomerReport(startDate, endDate) {
    try {
      const customerStats = await Customer.aggregate([
        {
          $match: {
            createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
          }
        },
        {
          $group: {
            _id: null,
            totalCustomers: { $sum: 1 },
            activeCustomers: {
              $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
            },
            completedOnboarding: {
              $sum: { $cond: [{ $eq: ['$onboarding.isCompleted', true] }, 1, 0] }
            }
          }
        }
      ]);

      const customerOrders = await Order.aggregate([
        {
          $match: {
            createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
          }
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
        { $unwind: '$customer' },
        {
          $project: {
            companyName: '$customer.companyName',
            customerCode: '$customer.customerCode',
            orderCount: 1,
            totalValue: 1,
            avgOrderValue: { $divide: ['$totalValue', '$orderCount'] }
          }
        },
        { $sort: { totalValue: -1 } }
      ]);

      return {
        summary: customerStats[0] || {
          totalCustomers: 0,
          activeCustomers: 0,
          completedOnboarding: 0
        },
        customerPerformance: customerOrders,
        period: { startDate, endDate }
      };

    } catch (error) {
      throw new Error(`Customer report generation failed: ${error.message}`);
    }
  }

  static async generateInventoryReport() {
    try {
      const productStats = await Product.aggregate([
        {
          $group: {
            _id: '$inventory.stockStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      const categoryStats = await Product.aggregate([
        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category'
          }
        },
        { $unwind: '$category' },
        {
          $group: {
            _id: '$category._id',
            categoryName: { $first: '$category.name' },
            productCount: { $sum: 1 },
            inStock: {
              $sum: { $cond: [{ $eq: ['$inventory.stockStatus', 'in_stock'] }, 1, 0] }
            },
            lowStock: {
              $sum: { $cond: [{ $eq: ['$inventory.stockStatus', 'low_stock'] }, 1, 0] }
            },
            outOfStock: {
              $sum: { $cond: [{ $eq: ['$inventory.stockStatus', 'out_of_stock'] }, 1, 0] }
            }
          }
        },
        { $sort: { productCount: -1 } }
      ]);

      const lowStockProducts = await Product.find({
        'inventory.stockStatus': { $in: ['low_stock', 'out_of_stock'] },
        isActive: true
      })
      .populate('categoryId', 'name')
      .select('name sku inventory.stockStatus categoryId')
      .sort({ 'inventory.stockStatus': 1, name: 1 });

      return {
        stockStatusDistribution: productStats,
        categoryBreakdown: categoryStats,
        lowStockAlerts: lowStockProducts,
        generatedAt: new Date()
      };

    } catch (error) {
      throw new Error(`Inventory report generation failed: ${error.message}`);
    }
  }

  static async generateOrderStatusReport(startDate, endDate) {
    try {
      const statusDistribution = await Order.aggregate([
        {
          $match: {
            createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
          }
        },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalValue: { $sum: '$totals.grandTotal' }
          }
        },
        { $sort: { count: -1 } }
      ]);

      const pendingApprovals = await Order.find({
        status: ORDER_STATUS.PENDING_APPROVAL,
        createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
      })
      .populate('customerId', 'companyName customerCode')
      .populate('placedBy', 'firstName lastName')
      .select('orderNumber totals.grandTotal createdAt approvals')
      .sort({ createdAt: -1 });

      const processingOrders = await Order.find({
        status: { $in: [ORDER_STATUS.PROCESSING, ORDER_STATUS.PARTIALLY_SHIPPED] },
        createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
      })
      .populate('customerId', 'companyName customerCode')
      .select('orderNumber status totals.grandTotal createdAt vendors')
      .sort({ createdAt: -1 });

      return {
        statusDistribution,
        pendingApprovals,
        processingOrders,
        period: { startDate, endDate }
      };

    } catch (error) {
      throw new Error(`Order status report generation failed: ${error.message}`);
    }
  }
}

module.exports = ReportService;