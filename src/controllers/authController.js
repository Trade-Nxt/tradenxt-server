const User = require('../models/User');
const { generateTokens } = require('../config/auth');

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Hardcoded admin login
    if (email === 'admin@tradenxt.com' && password === 'tradenxt123') {
      const { accessToken, refreshToken } = generateTokens('admin');
      return res.json({
        message: 'Login successful',
        user: {
          id: 'admin',
          email: 'admin@tradenxt.com',
          firstName: 'TradeNXT',
          lastName: 'Admin',
          role: 'super_admin',
          displayRole: 'Super Admin',
          userType: 'super_admin'
        },
        accessToken,
        refreshToken
      });
    }

    const user = await User.findOne({ email }).populate('customerId');
    
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.isLocked()) {
      return res.status(401).json({ error: 'Account temporarily locked' });
    }

    const isMatch = await user.comparePassword(password);
    
    if (!isMatch) {
      user.loginAttempts += 1;
      
      if (user.loginAttempts >= 5) {
        user.lockUntil = Date.now() + 30 * 60 * 1000; // 30 minutes
      }
      
      await user.save();
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Reset login attempts on successful login
    user.loginAttempts = 0;
    user.lockUntil = undefined;
    user.lastLogin = new Date();
    await user.save();

    const { accessToken, refreshToken } = generateTokens(user._id);

    // Determine display role based on user role and type
    let displayRole = user.role;
    if (user.role === 'central_admin') {
      displayRole = 'Central Admin';
    } else if (user.role === 'branch_admin') {
      displayRole = 'Branch Admin';
    } else if (user.role === 'super_admin') {
      displayRole = 'Super Admin';
    }

    res.json({
      message: 'Login successful',
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        displayRole: displayRole,
        userType: user.userType,
        branchId: user.branchId,
        customerId: user.customerId?._id
      },
      accessToken,
      refreshToken
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const refreshToken = async (req, res) => {
  try {
    const jwt = require('jsonwebtoken');
    const { refreshToken: token } = req.body;
    
    if (!token) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);
    
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id);

    res.json({
      accessToken,
      refreshToken: newRefreshToken
    });
  } catch (error) {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
};

const logout = async (req, res) => {
  // In a production app, you'd blacklist the token in Redis
  res.json({ message: 'Logged out successfully' });
};

const getMe = async (req, res) => {
  // Determine display role based on user role and type
  let displayRole = req.user.role;
  if (req.user.role === 'central_admin') {
    displayRole = 'Central Admin';
  } else if (req.user.role === 'branch_admin') {
    displayRole = 'Branch Admin';
  } else if (req.user.role === 'super_admin') {
    displayRole = 'Super Admin';
  }

  res.json({
    user: {
      id: req.user._id,
      email: req.user.email,
      firstName: req.user.firstName,
      lastName: req.user.lastName,
      role: req.user.role,
      displayRole: displayRole,
      userType: req.user.userType,
      branchId: req.user.branchId,
      customerId: req.user.customerId?._id,
      locationAccess: req.user.locationAccess
    }
  });
};

module.exports = {
  login,
  refreshToken,
  logout,
  getMe
};