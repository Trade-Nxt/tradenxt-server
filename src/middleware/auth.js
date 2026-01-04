const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticate = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    const decoded = jwt.verify(token, 'TradeNXTSecretKeyForJWTTokenGeneration!@#$%');
    
    // Handle hardcoded admin
    if (decoded.id === 'admin') {
      req.user = {
        _id: '507f1f77bcf86cd799439011',
        email: 'admin@tradenxt.com',
        role: 'super_admin',
        userType: 'main_admin',
        isActive: true,
        canApproveOrders: true,
        canCreateBranches: true
      };
      req.userType = 'main_admin';
      return next();
    }

    const user = await User.findById(decoded.id)
      .populate('customerId')
      .populate('branchId');
    
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid token or user inactive.' });
    }

    if (user.isLocked()) {
      return res.status(401).json({ error: 'Account temporarily locked.' });
    }

    req.user = user;
    req.userType = user.userType;
    req.branchId = user.branchId?._id || null;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token.' });
  }
};

const authorize = (roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
    }
    next();
  };
};

const checkLocationAccess = (req, res, next) => {
  const locationId = req.params.locationId || req.body.locationId;
  
  if (!locationId) return next();

  const hasAccess = req.user.locationAccess.some(
    loc => loc.locationId.toString() === locationId
  );

  if (!hasAccess && req.user.role !== 'super_admin' && req.user.role !== 'ops_admin') {
    return res.status(403).json({ error: 'Access denied to this location.' });
  }

  next();
};

const isMainAdmin = (req, res, next) => {
  if (req.user.userType !== 'main_admin') {
    return res.status(403).json({ error: 'Access denied. Main admin only.' });
  }
  next();
};

const isBranchUser = (req, res, next) => {
  if (req.user.userType !== 'branch_user') {
    return res.status(403).json({ error: 'Access denied. Branch user only.' });
  }
  next();
};

const canApproveOrders = (req, res, next) => {
  if (!req.user.canApproveOrders && req.user.userType !== 'main_admin') {
    return res.status(403).json({ error: 'Access denied. Order approval permission required.' });
  }
  next();
};

const canManageBranches = (req, res, next) => {
  if (!req.user.canCreateBranches && req.user.userType !== 'main_admin') {
    return res.status(403).json({ error: 'Access denied. Branch management permission required.' });
  }
  next();
};

const checkBranchAccess = (req, res, next) => {
  const branchId = req.params.branchId || req.body.branchId;
  
  if (req.user.userType === 'main_admin') {
    return next();
  }
  
  if (req.user.userType === 'branch_user' && req.user.branchId) {
    if (branchId && branchId !== req.user.branchId.toString()) {
      return res.status(403).json({ error: 'Access denied to this branch.' });
    }
  }
  
  next();
};

module.exports = {
  authenticate,
  authorize,
  checkLocationAccess,
  isMainAdmin,
  isBranchUser,
  canApproveOrders,
  canManageBranches,
  checkBranchAccess
};