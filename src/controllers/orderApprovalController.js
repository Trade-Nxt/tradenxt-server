const Order = require('../models/Order');
const Budget = require('../models/Budget');
const { ORDER_STATUS } = require('../config/constants');

// Get pending approval orders
const getPendingApprovalOrders = async (req, res) => {
  try {
    const { page = 1, limit = 10, branchId } = req.query;

    const query = {
      requiresApproval: true,
      approvalStatus: 'pending'
    };

    // Filter by main customer
    if (req.user.customerId) {
      query.customerId = req.user.customerId._id || req.user.customerId;
    }

    // Scope by branch level: HQ central admin sees only HQ orders, branch central admin sees only their branch
    const userBranchId = req.user.branchId?._id || req.user.branchId || null;
    if (userBranchId) {
      query.branchId = userBranchId;
    } else {
      query.branchId = null;
    }

    const orders = await Order.find(query)
      .populate('branchId', 'branchName branchCode')
      .populate('placedBy', 'firstName lastName email')
      .populate('items.productId', 'name sku images')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Order.countDocuments(query);

    res.json({
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Approve order
const approveOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { comments } = req.body;

    const order = await Order.findOne({
      _id: orderId,
      requiresApproval: true,
      approvalStatus: 'pending'
    }).populate('branchId');

    if (!order) {
      return res.status(404).json({ error: 'Order not found or already processed' });
    }

    // Verify central admin is at the same branch level as the order
    const approverBranchId = (req.user.branchId?._id || req.user.branchId || null)?.toString() || null;
    const orderBranchId = (order.branchId?._id || order.branchId || null)?.toString() || null;
    if (approverBranchId !== orderBranchId) {
      return res.status(403).json({ error: 'You can only approve orders from your own branch/headquarters.' });
    }

    // Check budget availability
    if (order.branchId) {
      const branchIdForBudget = order.branchId._id || order.branchId;
      const budget = await Budget.findOne({
        branchId: branchIdForBudget,
        isActive: true
      }).sort({ createdAt: -1 });

      if (budget) {
        const availableAmount = budget.allocatedAmount - budget.usedAmount;
        if (order.totals.grandTotal > availableAmount) {
          return res.status(400).json({ 
            error: 'Insufficient budget',
            available: availableAmount,
            required: order.totals.grandTotal
          });
        }

        // Update budget
        budget.usedAmount += order.totals.grandTotal;
        await budget.save();
      }
    }

    // Approve order
    order.approvalStatus = 'approved';
    order.approvedBy = req.user._id;
    order.approvedAt = new Date();
    order.status = ORDER_STATUS.APPROVED;
    
    order.timeline.push({
      status: 'approved',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: comments || 'Order approved by main admin'
    });

    await order.save();

    res.json({ 
      message: 'Order approved successfully', 
      order 
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Reject order
const rejectOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { rejectionReason } = req.body;

    if (!rejectionReason) {
      return res.status(400).json({ error: 'Rejection reason is required' });
    }

    const order = await Order.findOne({
      _id: orderId,
      requiresApproval: true,
      approvalStatus: 'pending'
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found or already processed' });
    }

    // Verify central admin is at the same branch level as the order
    const rejecterBranchId = (req.user.branchId?._id || req.user.branchId || null)?.toString() || null;
    const orderBranchIdForReject = (order.branchId?.toString()) || null;
    if (rejecterBranchId !== orderBranchIdForReject) {
      return res.status(403).json({ error: 'You can only reject orders from your own branch/headquarters.' });
    }

    // Reject order
    order.approvalStatus = 'rejected';
    order.approvedBy = req.user._id;
    order.approvedAt = new Date();
    order.rejectionReason = rejectionReason;
    order.status = ORDER_STATUS.CANCELLED;
    
    order.timeline.push({
      status: 'rejected',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: `Order rejected: ${rejectionReason}`
    });

    await order.save();

    res.json({ 
      message: 'Order rejected successfully', 
      order 
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get branch orders (for branch users)
const getBranchOrders = async (req, res) => {
  try {
    const { branchId } = req.params;
    const { page = 1, limit = 10, status, approvalStatus } = req.query;

    // Branch users can only see their own branch orders
    if (req.user.userType === 'branch_user' && req.user.branchId.toString() !== branchId) {
      return res.status(403).json({ error: 'Access denied to this branch' });
    }

    const query = { branchId };

    if (status) {
      query.status = status;
    }

    if (approvalStatus) {
      query.approvalStatus = approvalStatus;
    }

    const orders = await Order.find(query)
      .populate('items.productId', 'name sku images')
      .populate('placedBy', 'firstName lastName')
      .populate('approvedBy', 'firstName lastName')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Order.countDocuments(query);

    res.json({
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  getPendingApprovalOrders,
  approveOrder,
  rejectOrder,
  getBranchOrders
};
