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
        userType: 'super_admin',
        isActive: true,
        canApproveOrders: true,
        canCreateBranches: true
      };
      req.userType = 'super_admin';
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

  if (!hasAccess && req.user.role !== 'super_admin') {
    return res.status(403).json({ error: 'Access denied to this location.' });
  }

  next();
};

const isCentralAdmin = (req, res, next) => {
  if (req.user.userType !== 'central_admin') {
    return res.status(403).json({ error: 'Access denied. Central admin only.' });
  }
  next();
};

const isBranchAdmin = (req, res, next) => {
  if (req.user.userType !== 'branch_admin') {
    return res.status(403).json({ error: 'Access denied. Branch admin only.' });
  }
  next();
};

const canApproveOrders = (req, res, next) => {
  if (!req.user.canApproveOrders && req.user.userType !== 'central_admin') {
    return res.status(403).json({ error: 'Access denied. Order approval permission required.' });
  }
  next();
};

const canManageBranches = (req, res, next) => {
  if (!req.user.canCreateBranches && req.user.userType !== 'central_admin') {
    return res.status(403).json({ error: 'Access denied. Branch management permission required.' });
  }
  next();
};

const checkBranchAccess = (req, res, next) => {
  const branchId = req.params.branchId || req.body.branchId;
  
  if (req.user.userType === 'central_admin') {
    return next();
  }
  
  if (req.user.userType === 'branch_admin' && req.user.branchId) {
    if (branchId && branchId !== req.user.branchId.toString()) {
      return res.status(403).json({ error: 'Access denied to this branch.' });
    }
  }
  
  next();
};

const hidePricingForBranchAdmin = (req, res, next) => {
  // Store original json method
  const originalJson = res.json;
  
  // Override json method to filter pricing data for branch admins
  res.json = function(data) {
    if (req.user.role === 'branch_admin' && req.user.userType === 'branch_admin') {
      // Filter pricing data from response
      if (data.products) {
        data.products = data.products.map(product => {
          const filteredProduct = { ...product.toObject ? product.toObject() : product };
          delete filteredProduct.pricing;
          return filteredProduct;
        });
      }
      
      if (data.product) {
        const filteredProduct = { ...data.product.toObject ? data.product.toObject() : data.product };
        delete filteredProduct.pricing;
        data.product = filteredProduct;
      }
      
      if (data.order && data.order.items) {
        data.order.items = data.order.items.map(item => {
          const filteredItem = { ...item };
          delete filteredItem.unitPrice;
          delete filteredItem.totalAmount;
          delete filteredItem.taxableAmount;
          delete filteredItem.gstAmount;
          return filteredItem;
        });
        
        if (data.order.totals) {
          delete data.order.totals;
        }
      }
      
      if (data.orders) {
        data.orders = data.orders.map(order => {
          const filteredOrder = { ...order.toObject ? order.toObject() : order };
          if (filteredOrder.items) {
            filteredOrder.items = filteredOrder.items.map(item => {
              const filteredItem = { ...item };
              delete filteredItem.unitPrice;
              delete filteredItem.totalAmount;
              delete filteredItem.taxableAmount;
              delete filteredItem.gstAmount;
              return filteredItem;
            });
          }
          delete filteredOrder.totals;
          return filteredOrder;
        });
      }
    }
    
    // Call original json method
    originalJson.call(this, data);
  };
  
  next();
};

const restrictBranchAdminAccess = (req, res, next) => {
  if (req.user.role === 'branch_admin' && req.user.userType === 'branch_admin') {
    return res.status(403).json({ error: 'Access denied. This feature is not available for Branch Admins.' });
  }
  next();
};

module.exports = {
  authenticate,
  authorize,
  checkLocationAccess,
  isCentralAdmin,
  isBranchAdmin,
  canApproveOrders,
  canManageBranches,
  checkBranchAccess,
  hidePricingForBranchAdmin,
  restrictBranchAdminAccess
};