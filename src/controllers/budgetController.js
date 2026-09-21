const Budget = require('../models/Budget');
const Customer = require('../models/Customer');
const BudgetEnhancementRequest = require('../models/BudgetEnhancementRequest');
const { logAudit } = require('../services/auditService');

// Allocate budget to branch
const allocateBranchBudget = async (req, res) => {
  try {
    const { branchId, allocatedAmount, period, startDate, endDate, notes } = req.body;

    // Branch central admin cannot allocate budgets to other branches
    if (isBranchCentralAdmin(req.user)) {
      const userBranchId = (req.user.branchId?._id || req.user.branchId).toString();
      if (branchId !== userBranchId) {
        return res.status(403).json({ error: 'Access denied. You can only manage your own branch budget.' });
      }
    }

    // Verify branch exists
    const branch = await Customer.findOne({
      _id: branchId,
      customerType: 'branch'
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    // Create or update budget
    const budget = new Budget({
      customerId: branch.mainAdminId,
      branchId: branch._id,
      budgetType: 'branch',
      allocatedAmount,
      usedAmount: 0,
      period: period || 'monthly',
      startDate: startDate || new Date(),
      endDate: endDate || new Date(new Date().setMonth(new Date().getMonth() + 1)),
      allocatedBy: req.user._id,
      isActive: true,
      metadata: {
        notes: notes || ''
      }
    });

    await budget.save();

    res.status(201).json({
      message: 'Budget allocated successfully',
      budget
    });

    // Audit: budget created
    logAudit({
      customerId: branch.mainAdminId,
      branchId: branch._id,
      actor: req.user,
      category: 'budget',
      action: 'budget.created',
      description: `Budget of ₹${allocatedAmount.toLocaleString()} allocated to branch "${branch.branchName || branch.companyName}"`,
      entityType: 'budget',
      entityId: budget._id,
      metadata: { allocatedAmount, period: period || 'monthly' }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Helper: is this user a branch-level central admin (not HQ)?
const isBranchCentralAdmin = (user) =>
  (user.role === 'central_admin' || user.userType === 'central_admin') && !!user.branchId;

// Get main customer budget overview
const getMainBudget = async (req, res) => {
  try {
    const customerId = req.user.customerId?._id || req.user.customerId;
    const userRole = req.user.role;

    // Branch central admin: only return their own branch budget
    if (isBranchCentralAdmin(req.user)) {
      const branchId = req.user.branchId?._id || req.user.branchId;
      const Order = require('../models/Order');
      const bb = await Budget.findOne({ branchId, isActive: true }).populate('branchId', 'branchName branchCode');
      if (!bb) return res.json({ summary: null, branchBudgets: [] });
      const brResult = await Order.aggregate([
        { $match: { branchId, status: 'delivered' } },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);
      bb.usedAmount = brResult[0]?.total || 0;
      bb.availableAmount = bb.allocatedAmount - bb.usedAmount;
      await bb.save();
      return res.json({
        summary: {
          totalAllocated: bb.allocatedAmount,
          totalUsed: bb.usedAmount,
          totalAvailable: bb.availableAmount,
          utilizationPercentage: bb.allocatedAmount > 0 ? (bb.usedAmount / bb.allocatedAmount * 100).toFixed(2) : 0
        },
        branchBudgets: [bb]
      });
    }
    
    // If admin user, show all budgets across all customers
    if (!customerId && (userRole === 'super_admin')) {
      const allBudgets = await Budget.find({
        budgetType: 'branch',
        isActive: true
      }).populate('branchId', 'branchName branchCode')
        .populate('customerId', 'companyName');
      
      const totalAllocated = allBudgets.reduce((sum, b) => sum + b.allocatedAmount, 0);
      const totalUsed = allBudgets.reduce((sum, b) => sum + b.usedAmount, 0);
      const totalAvailable = totalAllocated - totalUsed;
      
      return res.json({
        summary: {
          totalAllocated,
          totalUsed,
          totalAvailable,
          utilizationPercentage: totalAllocated > 0 ? (totalUsed / totalAllocated * 100).toFixed(2) : 0
        },
        branchBudgets: allBudgets
      });
    }
    
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const Order = require('../models/Order');

    // Get HQ budget (budgetType: 'main')
    const hqBudget = await Budget.findOne({
      customerId,
      budgetType: 'main',
      isActive: true
    });

    // Compute HQ usedAmount from delivered orders
    if (hqBudget) {
      const hqResult = await Order.aggregate([
        { $match: { customerId, branchId: null, status: 'delivered' } },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);
      hqBudget.usedAmount = hqResult[0]?.total || 0;
      hqBudget.availableAmount = hqBudget.allocatedAmount - hqBudget.usedAmount;
      await hqBudget.save();
    }

    // Get all branch budgets
    const branchBudgets = await Budget.find({
      customerId,
      budgetType: 'branch',
      isActive: true
    }).populate('branchId', 'branchName branchCode');

    // Compute usedAmount for each branch budget
    for (const bb of branchBudgets) {
      const bId = bb.branchId?._id || bb.branchId;
      const brResult = await Order.aggregate([
        { $match: { branchId: bId, status: 'delivered' } },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);
      bb.usedAmount = brResult[0]?.total || 0;
      bb.availableAmount = bb.allocatedAmount - bb.usedAmount;
      await bb.save();
    }

    // Combine HQ + branch budgets for totals
    const allBudgets = hqBudget ? [hqBudget, ...branchBudgets] : branchBudgets;
    const totalAllocated = allBudgets.reduce((sum, b) => sum + b.allocatedAmount, 0);
    const totalUsed = allBudgets.reduce((sum, b) => sum + b.usedAmount, 0);
    const totalAvailable = totalAllocated - totalUsed;

    res.json({
      summary: {
        totalAllocated,
        totalUsed,
        totalAvailable,
        utilizationPercentage: totalAllocated > 0 ? (totalUsed / totalAllocated * 100).toFixed(2) : 0
      },
      hqBudget: hqBudget || null,
      branchBudgets
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get branch budget
const getBranchBudget = async (req, res) => {
  try {
    const { branchId } = req.params;
    const Order = require('../models/Order');

    // Branch users can only see their own budget
    if (req.user.userType === 'branch_user' && req.user.branchId && req.user.branchId.toString() !== branchId) {
      return res.status(403).json({ error: 'Access denied to this branch' });
    }

    let budget = await Budget.findOne({
      branchId,
      isActive: true,
      startDate: { $lte: new Date() },
      endDate: { $gte: new Date() }
    }).populate('branchId', 'branchName branchCode')
      .populate('allocatedBy', 'firstName lastName');

    if (!budget) {
      budget = await Budget.findOne({ branchId, isActive: true })
        .sort({ endDate: -1 })
        .populate('branchId', 'branchName branchCode')
        .populate('allocatedBy', 'firstName lastName');

      if (!budget) {
        // If no branch budget found and this is a branch_admin, try HQ budget as fallback
        if (req.user.role === 'branch_admin') {
          const customerId = req.user.customerId?._id || req.user.customerId;
          if (customerId) {
            const hqBudget = await Budget.findOne({
              customerId,
              budgetType: 'main',
              isActive: true
            }).lean();
            if (hqBudget) {
              const result = await Order.aggregate([
                { $match: { customerId: hqBudget.customerId, branchId: null, status: 'delivered' } },
                { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
              ]);
              hqBudget.usedAmount = result[0]?.total || 0;
              hqBudget.availableAmount = hqBudget.allocatedAmount - hqBudget.usedAmount;
              hqBudget.branchId = { branchName: 'Headquarters', branchCode: 'HQ' };
              return res.json({ budget: hqBudget });
            }
          }
        }
        return res.json({ budget: null, message: 'No budget allocated for this branch' });
      }
    }

    // Compute usedAmount from delivered orders for this branch
    const bId = budget.branchId?._id || budget.branchId;
    const result = await Order.aggregate([
      { $match: { branchId: bId, status: 'delivered' } },
      { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
    ]);
    const computedUsed = result[0]?.total || 0;
    if (budget.usedAmount !== computedUsed) {
      budget.usedAmount = computedUsed;
      budget.availableAmount = budget.allocatedAmount - computedUsed;
      await Budget.findByIdAndUpdate(budget._id, { usedAmount: computedUsed, availableAmount: budget.availableAmount });
    }

    res.json({ budget });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get budget overview (all budgets)
const getBudgetOverview = async (req, res) => {
  try {
    const customerId = req.user.customerId;
    
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const budgets = await Budget.find({
      customerId,
      isActive: true
    }).populate('branchId', 'branchName branchCode')
      .populate('allocatedBy', 'firstName lastName')
      .sort({ createdAt: -1 });

    const summary = {
      totalBudgets: budgets.length,
      totalAllocated: budgets.reduce((sum, b) => sum + b.allocatedAmount, 0),
      totalUsed: budgets.reduce((sum, b) => sum + b.usedAmount, 0),
      totalAvailable: budgets.reduce((sum, b) => sum + b.availableAmount, 0)
    };

    res.json({
      summary,
      budgets
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Update branch budget allocation
const updateBranchBudget = async (req, res) => {
  try {
    const { branchId } = req.params;
    const { allocatedAmount, period, startDate, endDate, notes } = req.body;

    // Branch central admin cannot update other branches' budgets
    if (isBranchCentralAdmin(req.user)) {
      const userBranchId = (req.user.branchId?._id || req.user.branchId).toString();
      if (branchId !== userBranchId) {
        return res.status(403).json({ error: 'Access denied. You can only manage your own branch budget.' });
      }
    }

    const budget = await Budget.findOne({
      branchId,
      isActive: true
    }).sort({ endDate: -1 });

    if (!budget) {
      return res.status(404).json({ error: 'No active budget found' });
    }

    // Cannot reduce below used amount
    if (allocatedAmount < budget.usedAmount) {
      return res.status(400).json({ 
        error: 'Cannot reduce budget below used amount',
        usedAmount: budget.usedAmount
      });
    }

    budget.allocatedAmount = allocatedAmount;
    if (period) budget.period = period;
    if (startDate) budget.startDate = new Date(startDate);
    if (endDate) budget.endDate = new Date(endDate);
    if (notes) {
      budget.metadata.notes = notes;
    }

    await budget.save();

    res.json({
      message: 'Budget updated successfully',
      budget
    });

    // Audit: budget updated
    logAudit({
      customerId: budget.customerId,
      branchId: budget.branchId || null,
      actor: req.user,
      category: 'budget',
      action: 'budget.updated',
      description: `Budget updated for branch — new allocation: ₹${allocatedAmount.toLocaleString()}`,
      entityType: 'budget',
      entityId: budget._id,
      metadata: { allocatedAmount, period: period || null }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Create budget enhancement request (Branch Admin only)
const createBudgetEnhancementRequest = async (req, res) => {
  try {
    const { requestedAmount, justification, priority, requestType } = req.body;
    
    if (!req.user.branchId) {
      return res.status(400).json({ error: 'Branch ID not found for user' });
    }

    // Get current budget
    const currentBudget = await Budget.findOne({
      branchId: req.user.branchId,
      isActive: true,
      startDate: { $lte: new Date() },
      endDate: { $gte: new Date() }
    });

    if (!currentBudget) {
      return res.status(404).json({ error: 'No active budget found for your branch' });
    }

    // Check for existing pending request
    const existingRequest = await BudgetEnhancementRequest.findOne({
      branchId: req.user.branchId,
      status: 'pending'
    });

    if (existingRequest) {
      return res.status(400).json({ error: 'You already have a pending budget enhancement request' });
    }

    const request = new BudgetEnhancementRequest({
      branchId: req.user.branchId,
      customerId: req.user.customerId,
      requestedBy: req.user._id,
      currentBudget: currentBudget.allocatedAmount,
      requestedAmount,
      justification,
      priority: priority || 'medium',
      requestType: requestType || 'increase',
      metadata: {
        originalRequestedAmount: requestedAmount
      }
    });

    await request.save();

    const populatedRequest = await BudgetEnhancementRequest.findById(request._id)
      .populate('branchId', 'branchName branchCode')
      .populate('requestedBy', 'firstName lastName email');

    res.status(201).json({
      message: 'Budget enhancement request submitted successfully',
      request: populatedRequest
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get budget enhancement requests (Central Admin - all requests, Branch Admin - own requests)
const getBudgetEnhancementRequests = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    let query = {};

    // Branch admins can only see their own requests
    if (req.user.role === 'branch_admin') {
      query.branchId = req.user.branchId;
    } else if (req.user.role === 'central_admin' && req.user.customerId) {
      // Central admins see requests for their customer
      query.customerId = req.user.customerId;
    }

    if (status) {
      query.status = status;
    }

    const requests = await BudgetEnhancementRequest.find(query)
      .populate('branchId', 'branchName branchCode')
      .populate('requestedBy', 'firstName lastName email')
      .populate('reviewedBy', 'firstName lastName email')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await BudgetEnhancementRequest.countDocuments(query);

    res.json({
      requests,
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

// Review budget enhancement request (Central Admin only)
const reviewBudgetEnhancementRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const { status, reviewComments, approvedAmount } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be either approved or rejected' });
    }

    const request = await BudgetEnhancementRequest.findById(requestId);
    if (!request) {
      return res.status(404).json({ error: 'Budget enhancement request not found' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ error: 'Request has already been reviewed' });
    }

    request.status = status;
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    request.reviewComments = reviewComments;

    if (status === 'approved') {
      const finalApprovedAmount = approvedAmount || request.requestedAmount;
      request.metadata.approvedAmount = finalApprovedAmount;
      request.metadata.effectiveDate = new Date();
      
      // Update the actual budget
      const budget = await Budget.findOne({
        branchId: request.branchId,
        isActive: true,
        startDate: { $lte: new Date() },
        endDate: { $gte: new Date() }
      });

      if (budget) {
        budget.allocatedAmount += finalApprovedAmount;
        await budget.save();
      }
    }

    await request.save();

    const populatedRequest = await BudgetEnhancementRequest.findById(request._id)
      .populate('branchId', 'branchName branchCode')
      .populate('requestedBy', 'firstName lastName email')
      .populate('reviewedBy', 'firstName lastName email');

    res.json({
      message: `Budget enhancement request ${status} successfully`,
      request: populatedRequest
    });

    // Audit: budget enhancement request reviewed
    const auditCustomerId = request.customerId?._id || request.customerId;
    if (auditCustomerId) {
      logAudit({
        customerId: auditCustomerId,
        branchId: request.branchId || null,
        actor: req.user,
        category: 'budget',
        action: status === 'approved' ? 'budget.updated' : 'budget.rejected',
        description: status === 'approved'
          ? `Budget enhancement request approved — ₹${request.metadata?.approvedAmount?.toLocaleString() || request.requestedAmount?.toLocaleString()} added to branch budget`
          : `Budget enhancement request rejected — reason: ${reviewComments || 'No reason provided'}`,
        entityType: 'budget',
        entityId: request._id,
        metadata: { requestedAmount: request.requestedAmount, approvedAmount: request.metadata?.approvedAmount || null, reviewComments: reviewComments || null },
        status: status === 'approved' ? 'success' : 'failed'
      });
    }
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Allocate or update HQ budget
const allocateHQBudget = async (req, res) => {
  try {
    // Branch central admins cannot touch HQ budget
    if (isBranchCentralAdmin(req.user)) {
      return res.status(403).json({ error: 'Access denied. Only HQ admins can manage the HQ budget.' });
    }

    const customerId = req.user.customerId?._id || req.user.customerId;
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const { allocatedAmount, period, startDate, endDate, notes } = req.body;

    // Check if HQ budget already exists
    let budget = await Budget.findOne({
      customerId,
      budgetType: 'main',
      isActive: true
    });

    if (budget) {
      // Update existing
      if (allocatedAmount < budget.usedAmount) {
        return res.status(400).json({
          error: 'Cannot reduce budget below used amount',
          usedAmount: budget.usedAmount
        });
      }
      budget.allocatedAmount = allocatedAmount;
      if (period) budget.period = period;
      if (startDate) budget.startDate = new Date(startDate);
      if (endDate) budget.endDate = new Date(endDate);
      if (notes) budget.metadata.notes = notes;
      await budget.save();

      // Audit: HQ budget updated
      logAudit({
        customerId,
        branchId: null,
        actor: req.user,
        category: 'budget',
        action: 'budget.updated',
        description: `HQ budget updated — new allocation: ₹${allocatedAmount.toLocaleString()}`,
        entityType: 'budget',
        entityId: budget._id,
        metadata: { allocatedAmount, period: period || null }
      });

      return res.json({ message: 'HQ budget updated successfully', budget });
    }

    // Create new
    budget = new Budget({
      customerId,
      branchId: null,
      budgetType: 'main',
      allocatedAmount,
      usedAmount: 0,
      period: period || 'monthly',
      startDate: startDate || new Date(),
      endDate: endDate || new Date(new Date().setMonth(new Date().getMonth() + 1)),
      allocatedBy: req.user._id,
      isActive: true,
      metadata: { notes: notes || '' }
    });

    await budget.save();
    res.status(201).json({ message: 'HQ budget allocated successfully', budget });

    // Audit: HQ budget created
    logAudit({
      customerId,
      branchId: null,
      actor: req.user,
      category: 'budget',
      action: 'budget.created',
      description: `HQ budget of ₹${allocatedAmount.toLocaleString()} allocated`,
      entityType: 'budget',
      entityId: budget._id,
      metadata: { allocatedAmount, period: period || 'monthly' }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get HQ budget
const getHQBudget = async (req, res) => {
  try {
    // Branch central admins cannot see HQ budget
    if (isBranchCentralAdmin(req.user)) {
      return res.status(403).json({ error: 'Access denied. Only HQ admins can view the HQ budget.' });
    }

    const customerId = req.user.customerId?._id || req.user.customerId;
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const Order = require('../models/Order');
    const budget = await Budget.findOne({
      customerId,
      budgetType: 'main',
      isActive: true
    }).lean();

    if (budget) {
      // Compute usedAmount from delivered HQ orders (branchId = null)
      const result = await Order.aggregate([
        { $match: { customerId: budget.customerId, branchId: null, status: 'delivered' } },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);
      budget.usedAmount = result[0]?.total || 0;
      budget.availableAmount = budget.allocatedAmount - budget.usedAmount;
      // Persist updated values
      await Budget.findByIdAndUpdate(budget._id, { usedAmount: budget.usedAmount, availableAmount: budget.availableAmount });
      // Add synthetic branchId info so branch budget page can display it
      budget.branchId = { branchName: 'Headquarters', branchCode: 'HQ' };
    }

    res.json({ budget: budget || null });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Recalculate all budgets for the customer (based on delivered orders)
const recalculateBudgets = async (req, res) => {
  try {
    const customerId = req.user.customerId?._id || req.user.customerId;
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const Order = require('../models/Order');

    // Get all active budgets for this customer
    const budgets = await Budget.find({ customerId, isActive: true });

    for (const budget of budgets) {
      const query = {
        customerId,
        status: 'delivered',
        budgetDeducted: true
      };

      if (budget.budgetType === 'branch') {
        query.branchId = budget.branchId;
      } else {
        // HQ budget: orders with no branchId
        query.branchId = null;
      }

      // Only count orders within budget period
      if (budget.startDate && budget.endDate) {
        query.createdAt = { $gte: budget.startDate, $lte: budget.endDate };
      }

      const result = await Order.aggregate([
        { $match: query },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);

      budget.usedAmount = result[0]?.total || 0;
      await budget.save();
    }

    // Also mark all delivered orders that haven't been marked yet
    await Order.updateMany(
      { customerId, status: 'delivered', budgetDeducted: { $ne: true } },
      { $set: { budgetDeducted: true } }
    );

    // Re-recalculate after marking
    for (const budget of budgets) {
      const query = {
        customerId,
        status: 'delivered'
      };

      if (budget.budgetType === 'branch') {
        query.branchId = budget.branchId;
      } else {
        query.branchId = null;
      }

      if (budget.startDate && budget.endDate) {
        query.createdAt = { $gte: budget.startDate, $lte: budget.endDate };
      }

      const result = await Order.aggregate([
        { $match: query },
        { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }
      ]);

      budget.usedAmount = result[0]?.total || 0;
      await budget.save();
    }

    const updatedBudgets = await Budget.find({ customerId, isActive: true })
      .populate('branchId', 'branchName branchCode');

    res.json({
      message: 'Budgets recalculated successfully',
      budgets: updatedBudgets
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  allocateBranchBudget,
  getMainBudget,
  getBranchBudget,
  getBudgetOverview,
  updateBranchBudget,
  allocateHQBudget,
  getHQBudget,
  recalculateBudgets,
  createBudgetEnhancementRequest,
  getBudgetEnhancementRequests,
  reviewBudgetEnhancementRequest
};