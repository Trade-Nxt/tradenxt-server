const Budget = require('../models/Budget');
const Customer = require('../models/Customer');
const BudgetEnhancementRequest = require('../models/BudgetEnhancementRequest');

// Allocate budget to branch
const allocateBranchBudget = async (req, res) => {
  try {
    const { branchId, allocatedAmount, period, startDate, endDate, notes } = req.body;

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
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get main customer budget overview
const getMainBudget = async (req, res) => {
  try {
    const customerId = req.user.customerId?._id || req.user.customerId;
    const userRole = req.user.role;
    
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

    // Get all branch budgets
    const branchBudgets = await Budget.find({
      customerId,
      budgetType: 'branch',
      isActive: true
    }).populate('branchId', 'branchName branchCode');

    // Calculate totals
    const totalAllocated = branchBudgets.reduce((sum, b) => sum + b.allocatedAmount, 0);
    const totalUsed = branchBudgets.reduce((sum, b) => sum + b.usedAmount, 0);
    const totalAvailable = totalAllocated - totalUsed;

    res.json({
      summary: {
        totalAllocated,
        totalUsed,
        totalAvailable,
        utilizationPercentage: totalAllocated > 0 ? (totalUsed / totalAllocated * 100).toFixed(2) : 0
      },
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

    // Branch users can only see their own budget
    if (req.user.userType === 'branch_user' && req.user.branchId.toString() !== branchId) {
      return res.status(403).json({ error: 'Access denied to this branch' });
    }

    const budget = await Budget.findOne({
      branchId,
      isActive: true,
      startDate: { $lte: new Date() },
      endDate: { $gte: new Date() }
    }).populate('branchId', 'branchName branchCode')
      .populate('allocatedBy', 'firstName lastName');

    if (!budget) {
      // Check if any budget exists at all (possibly expired)
      const anyBudget = await Budget.findOne({ branchId, isActive: true })
        .sort({ endDate: -1 })
        .populate('branchId', 'branchName branchCode')
        .populate('allocatedBy', 'firstName lastName');

      if (anyBudget) {
        return res.json({ budget: anyBudget, expired: true });
      }

      return res.json({ budget: null, message: 'No budget allocated for this branch' });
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
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

module.exports = {
  allocateBranchBudget,
  getMainBudget,
  getBranchBudget,
  getBudgetOverview,
  updateBranchBudget,
  createBudgetEnhancementRequest,
  getBudgetEnhancementRequests,
  reviewBudgetEnhancementRequest
};