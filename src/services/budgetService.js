const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Budget = require('../models/Budget');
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

  /**
   * Deduct order amount from the appropriate budget when order is delivered.
   * - If order has branchId → deduct from branch budget
   * - If order has no branchId → deduct from HQ budget (budgetType: 'main')
   */
  static async deductBudgetOnDelivery(order) {
    try {
      if (order.budgetDeducted) return; // already deducted

      const customerId = order.customerId?._id || order.customerId;
      if (!customerId) return;

      const amount = order.totals?.grandTotal || 0;
      if (amount <= 0) return;

      let budget;
      if (order.branchId) {
        // Order from a branch → deduct from that branch's budget only
        budget = await Budget.findOne({
          branchId: order.branchId._id || order.branchId,
          budgetType: 'branch',
          isActive: true
        });
      } else {
        // Order from HQ (no branchId) → deduct from HQ budget
        budget = await Budget.findOne({
          customerId,
          budgetType: 'main',
          isActive: true
        });
      }

      if (!budget) return; // no budget configured, skip

      budget.usedAmount += amount;
      await budget.save(); // pre-save hook recalculates availableAmount

      // Mark order as budget-deducted
      await Order.findByIdAndUpdate(order._id, { budgetDeducted: true });

      console.log(`[Budget] Deducted \u20b9${amount} from ${budget.budgetType} budget (ID: ${budget._id}) for order ${order.orderNumber}`);
    } catch (error) {
      console.error('[Budget] Deduction failed (non-fatal):', error.message);
    }
  }

  /**
   * Recalculate usedAmount for a budget based on all delivered orders.
   */
  static async recalculateBudget(budgetId) {
    try {
      const budget = await Budget.findById(budgetId);
      if (!budget) return;

      const query = {
        customerId: budget.customerId,
        status: ORDER_STATUS.DELIVERED,
        budgetDeducted: true
      };

      if (budget.budgetType === 'branch') {
        query.branchId = budget.branchId;
      } else {
        query.branchId = null;
      }

      // Only count orders within budget period
      if (budget.startDate) query.createdAt = { $gte: budget.startDate };
      if (budget.endDate) {
        query.createdAt = query.createdAt || {};
        query.createdAt.$lte = budget.endDate;
      }

      const result = await Order.aggregate([
        { $match: query },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);

      budget.usedAmount = result[0]?.total || 0;
      await budget.save();
      return budget;
    } catch (error) {
      console.error('[Budget] Recalculation failed:', error.message);
    }
  }
}

module.exports = BudgetService;