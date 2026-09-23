const bcrypt = require('bcryptjs');
const TestUser = require('../models/TestUser');

// GET /api/v1/customers/:customerId/test-users
const getTestUsers = async (req, res) => {
  try {
    const { customerId } = req.params;
    const users = await TestUser.find({ customerId })
      .select('-password')
      .populate('branchId', 'branchName branchCode companyName')
      .sort({ createdAt: -1 });
    res.json({ testUsers: users });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/v1/customers/:customerId/test-users
const createTestUser = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { firstName, lastName, email, phone, password, role, branchId } = req.body;

    if (!firstName || !lastName || !email || !password || !role) {
      return res.status(400).json({ error: 'firstName, lastName, email, password, and role are required' });
    }

    if (!['central_admin', 'branch_admin'].includes(role)) {
      return res.status(400).json({ error: 'role must be central_admin or branch_admin' });
    }

    const existing = await TestUser.findOne({ email: email.toLowerCase().trim(), customerId });
    if (existing) {
      return res.status(400).json({ error: 'A test user with this email already exists for this customer' });
    }

    const user = await TestUser.create({
      firstName,
      lastName,
      email,
      phone: phone || '',
      password,
      role,
      customerId,
      branchId: branchId || null
    });

    const { password: _pw, ...safe } = user.toObject();
    res.status(201).json({ message: 'Test user created successfully', testUser: safe });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// PUT /api/v1/customers/:customerId/test-users/:id
const updateTestUser = async (req, res) => {
  try {
    const { id, customerId } = req.params;
    const { firstName, lastName, phone, password, isActive } = req.body;

    const updateData = {};
    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName  !== undefined) updateData.lastName  = lastName;
    if (phone     !== undefined) updateData.phone     = phone;
    if (isActive  !== undefined) updateData.isActive  = isActive;
    if (password && password.trim().length >= 6) {
      updateData.password = await bcrypt.hash(password.trim(), 12);
    }

    const user = await TestUser.findOneAndUpdate(
      { _id: id, customerId },
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) return res.status(404).json({ error: 'Test user not found' });
    res.json({ message: 'Test user updated successfully', testUser: user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// DELETE /api/v1/customers/:customerId/test-users/:id
const deleteTestUser = async (req, res) => {
  try {
    const { id, customerId } = req.params;
    const user = await TestUser.findOneAndDelete({ _id: id, customerId });
    if (!user) return res.status(404).json({ error: 'Test user not found' });
    res.json({ message: 'Test user deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getTestUsers, createTestUser, updateTestUser, deleteTestUser };
