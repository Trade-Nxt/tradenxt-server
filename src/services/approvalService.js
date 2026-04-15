const User = require('../models/User');
const Customer = require('../models/Customer');
const { APPROVAL_STATUS, ORDER_STATUS } = require('../config/constants');

class ApprovalService {
  static async determineApprovals(order, placedByUser = null) {
    try {
      const customer = await Customer.findById(order.customerId);
      if (!customer) {
        throw new Error('Customer not found');
      }

      const approvals = [];

      // Get the user who placed the order if not provided
      if (!placedByUser && order.placedBy) {
        placedByUser = await User.findById(order.placedBy);
      }

      // Determine approval flow based on who placed the order
      if (placedByUser) {
        const placerRole = placedByUser.userType || placedByUser.role;
        
        if (placerRole === 'branch_admin') {
          // Branch Admin orders: requires Central Admin approval first
          
          // Resolve customerId — it may be a populated object or a raw ObjectId
          const customerIdToSearch = order.customerId?._id || order.customerId 
            || placedByUser.customerId?._id || placedByUser.customerId;

          console.log('[ApprovalService] branch_admin order, searching central_admin for customerId:', customerIdToSearch);

          let centralAdmin = null;
          if (customerIdToSearch) {
            centralAdmin = await User.findOne({
              customerId: customerIdToSearch,
              $or: [
                { role: 'central_admin' },
                { userType: 'central_admin' }
              ],
              isActive: true
            });
            console.log('[ApprovalService] centralAdmin found:', centralAdmin ? centralAdmin.email : 'NONE');
          }

          // Always push central_admin approval with null approverId
          // so ANY central admin for this customer can approve it
          approvals.push({
            level: 1,
            approverId: null,
            approverRole: 'central_admin',
            status: APPROVAL_STATUS.PENDING,
            isRequired: true
          });

          // Level 2: Super Admin approval
          approvals.push({
            level: 2,
            approverId: null,
            approverRole: 'super_admin',
            status: APPROVAL_STATUS.PENDING,
            isRequired: true
          });

        } else if (placerRole === 'central_admin') {
          // Central Admin orders: 1-level approval (Super Admin only)
          
          // Level 1: Super Admin approval
          approvals.push({
            level: 1,
            approverId: null, // Will be assigned to any super admin
            approverRole: 'super_admin',
            status: APPROVAL_STATUS.PENDING,
            isRequired: true
          });
        }
      } else {
        // Fallback to old logic if placer info not available
        // Check if approval is required for this customer
        if (!customer.settings || !customer.settings.approvalRequired) {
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
      }

      return approvals;

    } catch (error) {
      throw new Error(`Approval determination failed: ${error.message}`);
    }
  }

  static async processApproval(order, approverId, action, comments = '') {
    try {
      // First check if order is in a state that can be approved/rejected
      if (order.status !== ORDER_STATUS.PENDING_APPROVAL && order.approvalStatus !== 'pending') {
        throw new Error(`Order is not pending approval. Current status: ${order.status}`);
      }

      // Get the approver user to check their role
      // Handle hardcoded admin user
      let approver;
      let approverRole;
      
      if (approverId === 'admin') {
        // Hardcoded super admin
        approverRole = 'super_admin';
        approver = {
          _id: 'admin',
          role: 'super_admin',
          userType: 'super_admin'
        };
      } else {
        approver = await User.findById(approverId);
        if (!approver) {
          throw new Error('Approver not found');
        }
        approverRole = approver.userType || approver.role;
      }

      // Find if there's a specific approval for this user or role
      let approvalIndex = order.approvals.findIndex(a => {
        if (a.status !== APPROVAL_STATUS.PENDING) return false;

        // Match by explicit approverId
        if (a.approverId) {
          return a.approverId.toString() === approverId.toString();
        }

        // Match by role when approverId is null (open assignment)
        return a.approverRole === approverRole;
      });

      // If no specific approval found, check if user has permission to approve
      if (approvalIndex === -1) {
        // For super admin, they can approve any pending approval
        if (approverRole === 'super_admin') {
          // Find any pending approval
          approvalIndex = order.approvals.findIndex(
            a => a.status === APPROVAL_STATUS.PENDING
          );
          
          if (approvalIndex === -1) {
            // Create a new approval entry for super admin
            const newApproval = {
              level: 1,
              approverId: approverId,
              approverRole: 'super_admin',
              status: action,
              comments: comments,
              timestamp: new Date(),
              isRequired: true
            };
            order.approvals.push(newApproval);
            approvalIndex = order.approvals.length - 1;
          }
        } else {
          throw new Error('No pending approval found for this user');
        }
      }

      // Update the approval
      if (approvalIndex !== -1) {
        order.approvals[approvalIndex].status = action;
        order.approvals[approvalIndex].approverId = approverId;
        order.approvals[approvalIndex].comments = comments;
        order.approvals[approvalIndex].timestamp = new Date();
      }

      // Add timeline entry
      order.timeline.push({
        status: `approval_${action}`,
        timestamp: new Date(),
        updatedBy: approverId,
        comments: `Order ${action} by ${approverRole}: ${comments}`,
        metadata: { 
          level: order.approvals[approvalIndex].level,
          approverRole: approverRole
        }
      });

      // Update order status based on action
      if (action === APPROVAL_STATUS.REJECTED) {
        order.status = ORDER_STATUS.REJECTED;
        order.approvalStatus = 'rejected';
        order.rejectionReason = comments;
        order.approvedBy = approverId;
        order.approvedAt = new Date();
      } else if (action === APPROVAL_STATUS.APPROVED) {
        // Check if all required approvals are complete
        const pendingApprovals = order.approvals.filter(
          a => a.isRequired && a.status === APPROVAL_STATUS.PENDING
        );

        if (pendingApprovals.length === 0) {
          // All approvals complete - mark as approved
          order.status = ORDER_STATUS.APPROVED;
          order.approvalStatus = 'approved';
          order.approvedBy = approverId;
          order.approvedAt = new Date();
        } else {
          // Still have pending approvals - keep as pending_approval
          order.status = ORDER_STATUS.PENDING_APPROVAL;
          order.approvalStatus = 'pending';
        }
      }

      await order.save();

      // Auto-route and create VendorOrder when fully approved
      if (order.status === ORDER_STATUS.APPROVED) {
        try {
          // Run routing engine to find and assign best vendor
          const { routeOrder } = require('./routingEngine');
          const routingResult = await routeOrder(order._id);
          if (routingResult.success) {
            console.log(`[ApprovalService] Auto-routed order ${order._id} to vendor: ${routingResult.assignments?.[0]?.vendorName}`);
          } else {
            console.log(`[ApprovalService] Auto-routing failed for order ${order._id}: ${routingResult.message}`);
            // Fallback 1: if vendor was already manually assigned, create VendorOrder
            const freshOrder = await require('../models/Order').findById(order._id);
            if (freshOrder?.vendors && freshOrder.vendors.length > 0) {
              const vendorOrderService = require('./vendorOrderService');
              await vendorOrderService.createFromApprovedOrder(freshOrder);
            } else {
              // Fallback 2: assign to any active vendor and create VendorOrder
              const Vendor = require('../models/Vendor');
              const anyVendor = await Vendor.findOne({ isActive: true, status: { $in: ['active', 'approved'] } });
              if (anyVendor) {
                console.log(`[ApprovalService] Fallback: assigning to vendor ${anyVendor.companyName}`);
                freshOrder.vendors = freshOrder.vendors || [];
                freshOrder.vendors.push({
                  vendorId: anyVendor._id,
                  vendorName: anyVendor.companyName,
                  assignedItems: freshOrder.items.map(item => item._id),
                  status: 'assigned',
                  expectedDelivery: new Date(Date.now() + (anyVendor.leadTimeDays || 7) * 86400000)
                });
                freshOrder.routingStatus = 'assigned';
                freshOrder.routingLog = freshOrder.routingLog || [];
                freshOrder.routingLog.push({
                  timestamp: new Date(),
                  action: 'fallback_assignment',
                  vendorId: anyVendor._id,
                  vendorName: anyVendor.companyName,
                  reason: 'No eligible vendors from routing, assigned to first active vendor'
                });
                await freshOrder.save();
                const vendorOrderService = require('./vendorOrderService');
                await vendorOrderService.createFromApprovedOrder(freshOrder);
              } else {
                console.log('[ApprovalService] No active vendors found for fallback assignment');
              }
            }
          }
        } catch (err) {
          console.error('Auto-routing on approval failed (non-fatal):', err.message);
        }
      }

      return {
        success: true,
        message: `Order ${action} successfully`,
        orderStatus: order.status,
        approvalStatus: order.approvalStatus,
        pendingApprovals: order.approvals.filter(a => a.status === APPROVAL_STATUS.PENDING).length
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