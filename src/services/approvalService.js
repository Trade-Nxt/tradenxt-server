const User = require('../models/User');
const Customer = require('../models/Customer');
const { APPROVAL_STATUS, ORDER_STATUS } = require('../config/constants');

class ApprovalService {
  static async determineApprovals(order) {
    try {
      const customer = await Customer.findById(order.customerId);
      if (!customer) {
        throw new Error('Customer not found');
      }

      const approvals = [];

      // Check if approval is required for this customer
      if (!customer.settings.approvalRequired) {
        return approvals;
      }

      // Level 1: Budget-based approval
      if (order.totals.grandTotal > (customer.settings.autoApprovalLimit || 0)) {
        const approver = await User.findOne({
          customerId: order.customerId,
          role: { $in: ['central_admin', 'branch_admin'] },
          'approvalLimits.maxOrderValue': { $gte: order.totals.grandTotal },
          isActive: true
        }).sort({ 'approvalLimits.maxOrderValue': 1 });

        if (approver) {
          approvals.push({
            level: 1,
            approverId: approver._id,
            status: APPROVAL_STATUS.PENDING,
            isRequired: true
          });
        }
      }

      // Level 2: High-value approval (above customer max order value)
      if (customer.settings.maxOrderValue && 
          order.totals.grandTotal > customer.settings.maxOrderValue) {
        
        const seniorApprover = await User.findOne({
          customerId: order.customerId,
          role: 'central_admin',
          isActive: true
        });

        if (seniorApprover && !approvals.find(a => a.approverId.toString() === seniorApprover._id.toString())) {
          approvals.push({
            level: 2,
            approverId: seniorApprover._id,
            status: APPROVAL_STATUS.PENDING,
            isRequired: true
          });
        }
      }

      // Level 3: Budget exceeded approval
      if (!order.budgetCheck.isWithinBudget) {
        const budgetApprover = await User.findOne({
          customerId: order.customerId,
          role: 'central_admin',
          isActive: true
        });

        if (budgetApprover && !approvals.find(a => a.approverId.toString() === budgetApprover._id.toString())) {
          approvals.push({
            level: 3,
            approverId: budgetApprover._id,
            status: APPROVAL_STATUS.PENDING,
            isRequired: true
          });
        }
      }

      return approvals;

    } catch (error) {
      throw new Error(`Approval determination failed: ${error.message}`);
    }
  }

  static async processApproval(order, approverId, action, comments = '') {
    try {
      const approval = order.approvals.find(
        a => a.approverId.toString() === approverId.toString() && 
        a.status === APPROVAL_STATUS.PENDING
      );

      if (!approval) {
        throw new Error('No pending approval found for this user');
      }

      // Update approval status
      approval.status = action;
      approval.comments = comments;
      approval.timestamp = new Date();

      // Add timeline entry
      order.timeline.push({
        status: `approval_${action}`,
        timestamp: new Date(),
        updatedBy: approverId,
        comments: `Order ${action} by approver: ${comments}`,
        metadata: { level: approval.level }
      });

      // Check if all required approvals are complete
      const pendingApprovals = order.approvals.filter(
        a => a.isRequired && a.status === APPROVAL_STATUS.PENDING
      );

      const rejectedApprovals = order.approvals.filter(
        a => a.status === APPROVAL_STATUS.REJECTED
      );

      if (rejectedApprovals.length > 0) {
        // If any approval is rejected, reject the entire order
        order.status = ORDER_STATUS.REJECTED;
      } else if (pendingApprovals.length === 0) {
        // All approvals complete, approve the order
        order.status = ORDER_STATUS.APPROVED;
      }

      await order.save();

      return {
        success: true,
        message: `Order ${action} successfully`,
        orderStatus: order.status,
        pendingApprovals: pendingApprovals.length
      };

    } catch (error) {
      throw new Error(`Approval processing failed: ${error.message}`);
    }
  }

  static async getApprovalMatrix(customerId, orderValue, budgetExceeded = false) {
    try {
      const customer = await Customer.findById(customerId);
      const approvers = await User.find({
        customerId,
        role: { $in: ['central_admin', 'branch_admin'] },
        isActive: true
      }).select('firstName lastName email role approvalLimits');

      const matrix = [];

      // Budget-based approvers
      const budgetApprovers = approvers.filter(
        u => u.approvalLimits?.maxOrderValue >= orderValue
      );

      if (budgetApprovers.length > 0) {
        matrix.push({
          level: 1,
          type: 'budget_based',
          required: orderValue > (customer.settings?.autoApprovalLimit || 0),
          approvers: budgetApprovers
        });
      }

      // High-value approvers
      if (customer.settings?.maxOrderValue && orderValue > customer.settings.maxOrderValue) {
        const highValueApprovers = approvers.filter(u => u.role === 'central_admin');
        matrix.push({
          level: 2,
          type: 'high_value',
          required: true,
          approvers: highValueApprovers
        });
      }

      // Budget exceeded approvers
      if (budgetExceeded) {
        const budgetExceededApprovers = approvers.filter(u => u.role === 'central_admin');
        matrix.push({
          level: 3,
          type: 'budget_exceeded',
          required: true,
          approvers: budgetExceededApprovers
        });
      }

      return matrix;

    } catch (error) {
      throw new Error(`Approval matrix generation failed: ${error.message}`);
    }
  }
}

module.exports = ApprovalService;