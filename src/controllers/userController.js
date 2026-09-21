const User = require('../models/User');
const bcrypt = require('bcryptjs');
const { logAudit } = require('../services/auditService');

const getUsers = async (req, res) => {
  try {
    const { customerId, branchId, page = 1, limit = 10 } = req.query;
    const query = {};

    const isCentralAdmin = req.user.role === 'central_admin' || req.user.userType === 'central_admin';
    if (isCentralAdmin) {
      const adminCustomerId = req.user.customerId?._id || req.user.customerId;
      const adminBranchId   = req.user.branchId?._id  || req.user.branchId;
      query.userType = { $ne: 'vendor' };
      if (adminBranchId) {
        // Branch central admin — see only users of their own branch
        query.branchId = adminBranchId;
      } else if (adminCustomerId) {
        // HQ central admin — see all users under this company (HQ + all branches)
        query.customerId = adminCustomerId;
      }
    } else if (customerId) {
      query.customerId = customerId;
      if (branchId) {
        query.branchId = branchId;
      } else {
        query.$or = [{ branchId: null }, { branchId: { $exists: false } }];
      }
    }

    const users = await User.find(query)
      .select('-password')
      .populate('branchId', 'branchName branchCode companyName')
      .populate('customerId', 'companyName customerType')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await User.countDocuments(query);

    res.json({
      users,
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

const getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const createUser = async (req, res) => {
  try {
    const { 
      firstName, 
      lastName, 
      email, 
      contactNo, 
      password,
      role,
      userType,
      customerId,
      branchId,
      canApproveOrders,
      canCreateBranches,
      departmentName, 
      designation, 
      branchName, 
      branchLocation 
    } = req.body;

    if (!firstName || !lastName) {
      return res.status(400).json({ 
        error: 'firstName and lastName are required' 
      });
    }

    if (!email) {
      return res.status(400).json({ 
        error: 'email is required' 
      });
    }

    if (!contactNo) {
      return res.status(400).json({ 
        error: 'contactNo is required' 
      });
    }

    // Check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ 
        error: 'Email already exists. Please use a different email.' 
      });
    }

    // Use provided password or generate temporary password
    const userPassword = password || Math.random().toString(36).slice(-8) + Math.random().toString(36).slice(-8).toUpperCase();
    const mustChangePassword = !password; // temp passwords must be changed

    // Determine role and userType
    const userRole = role || 'central_admin';
    const userUserType = userType || (userRole === 'branch_admin' ? 'branch_admin' : 'central_admin');

    // Use provided customerId, or inherit from authenticated user
    const effectiveCustomerId = customerId || req.user?.customerId?._id || req.user?.customerId || null;
    const effectiveBranchId = branchId || null;

    // Create user
    const user = new User({
      email,
      password: userPassword,
      firstName,
      lastName,
      phone: contactNo,
      role: userRole,
      userType: userUserType,
      customerId: effectiveCustomerId,
      branchId: effectiveBranchId,
      canApproveOrders: canApproveOrders || false,
      canCreateBranches: canCreateBranches || false,
      mustChangePassword,
      isActive: true
    });

    await user.save();

    // Audit: user created
    const userCustomerId = effectiveCustomerId;
    if (userCustomerId) {
      // Resolve root client if branch user
      let rootCustomerId = userCustomerId;
      if (effectiveBranchId) {
        try {
          const Customer = require('../models/Customer');
          const branch = await Customer.findById(effectiveBranchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      logAudit({
        customerId: rootCustomerId,
        branchId: effectiveBranchId || null,
        actor: req.user,
        category: 'user',
        action: 'user.created',
        description: `User ${firstName} ${lastName} (${userRole.replace('_', ' ')}) created in ${effectiveBranchId ? 'branch' : 'client'}`,
        entityType: 'user',
        entityId: user._id,
        entityRef: user.email,
        metadata: { role: userRole, email, canApproveOrders: canApproveOrders || false, canCreateBranches: canCreateBranches || false }
      });
    }

    res.status(201).json({
      message: 'User created successfully',
      user: {
        _id: user._id,
        name: `${user.firstName} ${user.lastName}`,
        email: user.email,
        phone: user.phone,
        role: user.role,
        userType: user.userType,
        customerId: user.customerId,
        branchId: user.branchId,
        isActive: user.isActive,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(400).json({ error: error.message });
  }
};

const updateUser = async (req, res) => {
  try {
    const { contactNo, status, password, branchName, branchLocation, ...rest } = req.body;

    const updateData = { ...rest };
    if (contactNo !== undefined) updateData.phone = contactNo;
    if (status !== undefined) updateData.isActive = status === 'active';
    if (updateData.role) updateData.userType = updateData.role;
    if (password && password.trim()) {
      updateData.password = await bcrypt.hash(password.trim(), 12);
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Audit: user updated
    const updatedCustomerId = user.customerId?._id || user.customerId;
    if (updatedCustomerId) {
      let rootCustomerId = updatedCustomerId;
      if (user.branchId) {
        try {
          const Customer = require('../models/Customer');
          const branch = await Customer.findById(user.branchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      const changedFields = Object.keys(rest).filter(k => k !== 'password');
      if (password) changedFields.push('password');
      if (contactNo !== undefined) changedFields.push('phone');
      if (status !== undefined) changedFields.push('isActive');
      logAudit({
        customerId: rootCustomerId,
        branchId: user.branchId || null,
        actor: req.user,
        category: 'user',
        action: password ? 'user.password_changed' : 'user.updated',
        description: password
          ? `Password changed for user ${user.firstName} ${user.lastName}`
          : `User ${user.firstName} ${user.lastName} updated — fields: ${changedFields.join(', ')}`,
        entityType: 'user',
        entityId: user._id,
        entityRef: user.email,
        metadata: { changedFields }
      });
    }

    res.json({
      message: 'User updated successfully',
      user
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Check if ID is a valid MongoDB ObjectId
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const user = await User.findByIdAndDelete(id);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateUserStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: status === 'active' },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: 'User status updated successfully',
      user
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

module.exports = {
  getUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  updateUserStatus
};
