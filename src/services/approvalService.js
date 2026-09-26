const User = require('../models/User');
const Customer = require('../models/Customer');
const { APPROVAL_STATUS, ORDER_STATUS } = require('../config/constants');
const { logAudit } = require('./auditService');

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
          // The central admin must be at the same branch level as the placer
          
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
      // Ensure comments is always a string
      comments = comments || '';

      // First check if order is in a state that can be approved/rejected
      if (order.status !== ORDER_STATUS.PENDING_APPROVAL && order.approvalStatus !== 'pending') {
        throw new Error(`Order is not pending approval. Current status: ${order.status}, approvalStatus: ${order.approvalStatus}`);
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
        approverRole = approver.role || approver.userType;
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

      await order.save({ validateModifiedOnly: true });

      // Audit: order approval/rejection
      const auditCustomerId = order.customerId?._id || order.customerId;
      if (auditCustomerId) {
        const isApproved = action === APPROVAL_STATUS.APPROVED;
        const isFullyApproved = isApproved && order.status === ORDER_STATUS.APPROVED;
        logAudit({
          customerId: auditCustomerId,
          branchId: order.branchId || null,
          actor: { id: approverId?.toString(), name: approver.firstName ? `${approver.firstName} ${approver.lastName || ''}`.trim() : 'Admin', role: approverRole, email: approver.email || null },
          category: 'approval',
          action: isApproved ? 'order.approved' : 'order.rejected',
          description: isApproved
            ? (isFullyApproved ? `Order ${order.orderNumber} fully approved by ${approverRole.replace('_', ' ')}` : `Order ${order.orderNumber} approved at level ${order.approvals[approvalIndex]?.level} by ${approverRole.replace('_', ' ')} — awaiting further approval`)
            : `Order ${order.orderNumber} rejected by ${approverRole.replace('_', ' ')}${comments ? ` — ${comments}` : ''}`,
          entityType: 'order',
          entityId: order._id,
          entityRef: order.orderNumber,
          metadata: { approverRole, level: order.approvals[approvalIndex]?.level, comments: comments || null, fullyApproved: isFullyApproved }
        });
      }

      // Send notification to order placer on approval/rejection
      try {
        const { sendNotification } = require('./notificationService');
        const placedByUser = order.placedBy ? await User.findById(order.placedBy).select('role userType') : null;
        const notifRole = placedByUser?.role || placedByUser?.userType || null;

        if (notifRole && notifRole !== 'super_admin') {
          if (action === APPROVAL_STATUS.APPROVED && order.status === ORDER_STATUS.APPROVED) {
            await sendNotification({
              recipientRole: notifRole,
              recipientUserId: order.placedBy,
              type: 'order_approved',
              title: 'Order Approved',
              message: `Your order #${order.orderNumber} has been fully approved and is now being processed.`,
              data: { orderId: order._id }
            });
          } else if (action === APPROVAL_STATUS.REJECTED) {
            await sendNotification({
              recipientRole: notifRole,
              recipientUserId: order.placedBy,
              type: 'order_rejected',
              title: 'Order Rejected',
              message: `Your order #${order.orderNumber} has been rejected. Reason: ${comments || 'No reason provided'}`,
              data: { orderId: order._id }
            });
          }
        }
      } catch (notifErr) {
        console.error('Approval notification failed (non-fatal):', notifErr.message);
      }

      // Auto-route and create VendorOrder when fully approved
      if (order.status === ORDER_STATUS.APPROVED) {
        try {
          const { routeOrder } = require('./routingEngine');
          const routingResult = await routeOrder(order._id);
          if (routingResult.success) {
            console.log(`[ApprovalService] Auto-routed order ${order._id} to vendor: ${routingResult.assignments?.[0]?.vendorName}`);
          } else {
            // Vendor already manually assigned — create VendorOrders now so vendor portal can see it
            console.log(`[ApprovalService] Skipping auto-route for order ${order._id}: ${routingResult.message}`);
            if (order.vendors && order.vendors.length > 0 && (!order.childOrderIds || order.childOrderIds.length === 0)) {
              const vendorOrderService = require('./vendorOrderService');
              await vendorOrderService.createFromApprovedOrder(order);
              console.log(`[ApprovalService] Created VendorOrder(s) for manually-assigned order ${order._id}`);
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