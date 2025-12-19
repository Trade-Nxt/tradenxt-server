const Order = require('../models/Order');
const Customer = require('../models/Customer');
const { ORDER_STATUS } = require('../config/constants');

class BudgetService {
  static async checkBudget(customerId, locationId, orderValue) {
    try {
      const customer = await Customer.findById(customerId);
      if (!customer) {
        throw new Error('Customer not found');
      }

      const location = customer.locations.id(locationId);
      if (!location) {
        throw new Error('Location not found');
      }

      // If no budget set, allow order
      if (!location.monthlyBudget || location.monthlyBudget <= 0) {
        return {
          isWithinBudget: true,
          monthlyBudget: 0,
          usedBudget: 0,
          remainingBudget: 0,
          message: 'No budget limit set'
        };
      }

      // Calculate current month usage
      const currentDate = new Date();
      const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

      const usedBudget = await Order.aggregate([
        {
          $match: {
            customerId: customer._id,
            locationId: location._id,
            status: { 
              $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.DRAFT] 
            },
            createdAt: {
              $gte: startOfMonth,
              $lte: endOfMonth
            }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$totals.grandTotal' }
          }
        }
      ]);

      const currentUsed = usedBudget[0]?.total || 0;
      const totalAfterOrder = currentUsed + orderValue;
      const remainingBudget = location.monthlyBudget - totalAfterOrder;

      return {
        isWithinBudget: totalAfterOrder <= location.monthlyBudget,
        monthlyBudget: location.monthlyBudget,
        usedBudget: currentUsed,
        remainingBudget: Math.max(0, remainingBudget),
        exceedsBy: Math.max(0, totalAfterOrder - location.monthlyBudget),
        orderValue,
        totalAfterOrder
      };

    } catch (error) {
      throw new Error(`Budget check failed: ${error.message}`);
    }
  }

  static async updateLocationBudgetUsage(customerId, locationId) {
    try {
      const customer = await Customer.findById(customerId);
      const location = customer.locations.id(locationId);
      
      if (!location) return;

      const currentDate = new Date();
      const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

      const usedBudget = await Order.aggregate([
        {
          $match: {
            customerId: customer._id,
            locationId: location._id,
            status: { 
              $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.DRAFT] 
            },
            createdAt: {
              $gte: startOfMonth,
              $lte: endOfMonth
            }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$totals.grandTotal' }
          }
        }
      ]);

      location.budgetUsed = usedBudget[0]?.total || 0;
      await customer.save();

      return location.budgetUsed;

    } catch (error) {
      console.error('Budget update failed:', error);
    }
  }
}

module.exports = BudgetService;