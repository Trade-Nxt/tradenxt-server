const Customer = require('../models/Customer');
const User = require('../models/User');
const Budget = require('../models/Budget');
const bcrypt = require('bcryptjs');

// Create branch
const createBranch = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { branchName, contactDetails, addresses, initialBudget } = req.body;

    // Verify main customer exists
    const mainCustomer = await Customer.findById(customerId);
    if (!mainCustomer || mainCustomer.customerType !== 'main_admin') {
      return res.status(404).json({ error: 'Main customer not found' });
    }

    // Create branch
    const branch = new Customer({
      companyName: branchName,
      branchName,
      customerType: 'branch',
      parentCustomerId: customerId,
      mainAdminId: customerId,
      contactDetails,
      addresses,
      isActive: true
    });

    await branch.save();

    // Create initial budget if provided
    if (initialBudget && initialBudget > 0) {
      const budget = new Budget({
        customerId: mainCustomer._id,
        branchId: branch._id,
        budgetType: 'branch',
        allocatedAmount: initialBudget,
        usedAmount: 0,
        period: 'monthly',
        startDate: new Date(),
        endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
        allocatedBy: req.user._id,
        isActive: true
      });
      await budget.save();
    }

    res.status(201).json({ 
      message: 'Branch created successfully', 
      branch 
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get all branches for a customer
const getBranches = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { page = 1, limit = 10, search } = req.query;

    const query = { 
      parentCustomerId: customerId,
      customerType: 'branch'
    };

    if (search) {
      query.$or = [
        { branchName: { $regex: search, $options: 'i' } },
        { branchCode: { $regex: search, $options: 'i' } }
      ];
    }

    const branches = await Customer.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Customer.countDocuments(query);

    res.json({
      branches,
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

// Get branch by ID
const getBranchById = async (req, res) => {
  try {
    const { branchId } = req.params;

    const branch = await Customer.findOne({
      _id: branchId,
      customerType: 'branch'
    }).populate('parentCustomerId');

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    res.json({ branch });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Update branch
const updateBranch = async (req, res) => {
  try {
    const { branchId } = req.params;
    const updates = req.body;

    // Prevent changing critical fields
    delete updates.customerType;
    delete updates.parentCustomerId;
    delete updates.mainAdminId;
    delete updates.branchCode;

    const branch = await Customer.findOneAndUpdate(
      { _id: branchId, customerType: 'branch' },
      updates,
      { new: true, runValidators: true }
    );

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    res.json({ message: 'Branch updated successfully', branch });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Delete branch
const deleteBranch = async (req, res) => {
  try {
    const { branchId } = req.params;

    // Check if branch has active orders
    const Order = require('../models/Order');
    const activeOrders = await Order.countDocuments({ 
      branchId, 
      status: { $in: ['pending', 'confirmed', 'processing'] }
    });

    if (activeOrders > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete branch with active orders' 
      });
    }

    const branch = await Customer.findOneAndDelete({
      _id: branchId,
      customerType: 'branch'
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    // Deactivate branch users
    await User.updateMany(
      { branchId },
      { isActive: false }
    );

    res.json({ message: 'Branch deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Create branch user
const createBranchUser = async (req, res) => {
  try {
    const { branchId } = req.params;
    const { firstName, lastName, email, phone } = req.body;

    // Verify branch exists
    const branch = await Customer.findOne({
      _id: branchId,
      customerType: 'branch'
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    // Generate temporary password
    const tempPassword = Math.random().toString(36).slice(-8);

    // Create user
    const user = new User({
      email,
      password: tempPassword,
      firstName,
      lastName,
      phone,
      role: 'customer',
      userType: 'branch_user',
      customerId: branch.mainAdminId,
      branchId: branch._id,
      canApproveOrders: false,
      canCreateBranches: false,
      isActive: true
    });

    await user.save();

    res.status(201).json({
      message: 'Branch user created successfully',
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        tempPassword
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

module.exports = {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
  createBranchUser
};
