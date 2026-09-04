const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');
const User = require('../models/User');
const Customer = require('../models/Customer');

const cognitoClient = jwksClient({
  jwksUri: `https://cognito-idp.${process.env.COGNITO_REGION || process.env.AWS_REGION || 'ap-south-1'}.amazonaws.com/${process.env.COGNITO_USER_POOL_ID}/.well-known/jwks.json`,
  cache: true,
  rateLimit: true,
})

const webCognitoClient = process.env.WEB_COGNITO_USER_POOL_ID
  ? jwksClient({
      jwksUri: `https://cognito-idp.${process.env.COGNITO_REGION || process.env.AWS_REGION || 'ap-south-1'}.amazonaws.com/${process.env.WEB_COGNITO_USER_POOL_ID}/.well-known/jwks.json`,
      cache: true,
      rateLimit: true,
    })
  : null

const verifyCognitoToken = (token, useWebPool = false) => new Promise((resolve, reject) => {
  const pool = useWebPool ? webCognitoClient : cognitoClient
  if (!pool) return reject(new Error('Web Cognito pool not configured'))
  const getKey = (header, callback) => {
    pool.getSigningKey(header.kid, (err, key) => {
      if (err) return callback(err)
      callback(null, key.getPublicKey())
    })
  }
  jwt.verify(token, getKey, { algorithms: ['RS256'] }, (err, decoded) => {
    if (err) return reject(err)
    resolve(decoded)
  })
})

const authenticate = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    // Detect Cognito token (RS256, has cognito issuer) vs server JWT (HS256)
    const unverified = jwt.decode(token, { complete: true })
    if (unverified?.header?.alg === 'RS256') {
      const region = process.env.COGNITO_REGION || process.env.AWS_REGION || 'ap-south-1'
      const dashboardPoolId = process.env.COGNITO_USER_POOL_ID
      const webPoolId = process.env.WEB_COGNITO_USER_POOL_ID
      const dashboardIssuer = `https://cognito-idp.${region}.amazonaws.com/${dashboardPoolId}`
      const webIssuer = webPoolId ? `https://cognito-idp.${region}.amazonaws.com/${webPoolId}` : null

      // Decode issuer without verifying signature first — fast pool routing
      const tokenIssuer = unverified?.payload?.iss

      let decoded = null
      let isDashboardAdmin = false

      if (tokenIssuer === dashboardIssuer) {
        try {
          decoded = await verifyCognitoToken(token, false)
          isDashboardAdmin = true
        } catch { decoded = null }
      } else if (webIssuer && tokenIssuer === webIssuer) {
        try {
          decoded = await verifyCognitoToken(token, true)
        } catch { decoded = null }
      }

      if (!decoded) {
        return res.status(401).json({ error: 'Invalid token issuer.' })
      }

      if (isDashboardAdmin) {
        req.user = {
          _id: 'admin',
          email: decoded.email || decoded.username || '',
          firstName: decoded.given_name || '',
          lastName: decoded.family_name || '',
          role: 'super_admin',
          userType: 'super_admin',
          isActive: true,
          canApproveOrders: true,
          canCreateBranches: true,
        }
        req.userType = 'super_admin'
      } else {
        // Web portal Cognito token — attach email for cognitoLogin to use
        req.cognitoEmail = decoded.email || decoded.username || ''
        req.user = { _id: 'cognito_web', role: 'cognito_web', isActive: true }
      }
      return next()
    }

    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET environment variable is not set');
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Handle hardcoded admin
    if (decoded.id === 'admin') {
      req.user = {
        _id: 'admin',  // Keep as 'admin' for consistency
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
      .populate('branchId')
      .populate('vendorId');
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid token or user inactive.' });
    }
    
    if (!user.isActive) {
      return res.status(401).json({ error: 'Invalid token or user inactive.' });
    }

    if (user.isLocked && user.isLocked()) {
      return res.status(401).json({ error: 'Account temporarily locked.' });
    }

    req.user = user;
    // Normalize vendorId to always be an ObjectId (not the populated object)
    if (user.vendorId && user.vendorId._id) {
      req.user = { ...user.toObject(), vendorId: user.vendorId._id };
    }
    req.userType = user.userType;
    req.branchId = user.branchId?._id || null;
    next();
  } catch (error) {
    console.error('Authentication error:', error.message);
    res.status(401).json({ error: 'Invalid token.' });
  }
};

const authorize = (roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role) && !roles.includes(req.user.userType)) {
      return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
    }
    next();
  };
};

const checkLocationAccess = (req, res, next) => {
  const locationId = req.params.locationId || req.body.locationId;
  
  if (!locationId) return next();

  const hasAccess = (req.user.locationAccess || []).some(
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
  
  // Super admin has access to all branches
  if (req.user.role === 'super_admin') {
    return next();
  }
  
  // Central admin has access to all branches under their customer
  if (req.user.userType === 'central_admin') {
    return next();
  }
  
  // Branch admin can only access their own branch
  if (req.user.userType === 'branch_admin' && req.user.branchId) {
    const userBranchId = (req.user.branchId._id || req.user.branchId).toString();
    if (branchId && branchId !== userBranchId) {
      return res.status(403).json({ error: 'Access denied to this branch.' });
    }
  }
  
  next();
};

// Middleware to filter data based on branch for branch admins
const filterBranchData = (req, res, next) => {
  // Store original json method
  const originalJson = res.json;
  
  // Override json method to filter branch data for branch admins
  res.json = function(data) {
    // Only filter for branch admins — central/super admins see everything
    if (req.user.role === 'branch_admin' && req.user.userType === 'branch_admin' && req.user.branchId) {
      // Never filter the pending-approval endpoint
      if (!req.path.includes('pending-approval')) {
        const userBranchId = (req.user.branchId._id || req.user.branchId).toString();
        
        if (data.orders && Array.isArray(data.orders)) {
          data.orders = data.orders.filter(order => {
            const orderBranchId = (order.branchId?._id || order.branchId)?.toString();
            return orderBranchId === userBranchId;
          });
        }
        
        if (data.branches && Array.isArray(data.branches)) {
          data.branches = data.branches.filter(branch => {
            const branchId = branch._id?.toString() || branch._id;
            return branchId === userBranchId;
          });
        }
        
        if (data.users && Array.isArray(data.users)) {
          data.users = data.users.filter(user => {
            const userBranch = user.branchId?.toString() || user.branchId;
            return userBranch === userBranchId;
          });
        }
        
        if (data.requests && Array.isArray(data.requests)) {
          data.requests = data.requests.filter(request => {
            const requestBranchId = request.branchId?.toString() || request.branchId;
            return requestBranchId === userBranchId;
          });
        }
      }
    }
    
    originalJson.call(this, data);
  };
  
  next();
};

// Middleware to validate cross-branch access prevention
const preventCrossBranchAccess = (req, res, next) => {
  // Super admin can access everything
  if (req.user.role === 'super_admin') {
    return next();
  }
  
  // Central admin can access all branches under their customer
  if (req.user.userType === 'central_admin') {
    return next();
  }
  
  // For branch admins, validate that any branch-related request is for their branch
  if (req.user.userType === 'branch_admin' && req.user.branchId) {
    const userBranchId = (req.user.branchId._id || req.user.branchId).toString();
    
    // Check URL params
    if (req.params.branchId && req.params.branchId !== userBranchId) {
      return res.status(403).json({ 
        error: 'Access denied. You can only access data from your own branch.' 
      });
    }
    
    // Check query params
    if (req.query.branchId && req.query.branchId !== userBranchId) {
      return res.status(403).json({ 
        error: 'Access denied. You can only access data from your own branch.' 
      });
    }
    
    // Check body params
    if (req.body.branchId && req.body.branchId !== userBranchId) {
      return res.status(403).json({ 
        error: 'Access denied. You can only access data from your own branch.' 
      });
    }
  }
  
  next();
};

const hidePricingForBranchAdmin = (req, res, next) => {
  // Store original json method
  const originalJson = res.json;
  
  // Override json method to filter pricing data for branch admins
  res.json = function(data) {
    // Check if user is branch admin (either by role or userType)
    const isBranchAdmin = req.user && (
      req.user.role === 'branch_admin' || 
      req.user.userType === 'branch_admin'
    );
    
    if (isBranchAdmin) {
      // Helper to strip adhoc price fields from a single order object
      const stripAdhocPrices = (order) => {
        if (order && order.adhocDetails) {
          const stripped = { ...order.toObject ? order.toObject() : order };
          stripped.adhocDetails = { ...stripped.adhocDetails };

          // Build confirmedPriceSummary BEFORE stripping
          if (stripped.adhocDetails.quoteApprovalStatus === 'approved') {
            stripped.confirmedPriceSummary = {
              itemName: stripped.adhocDetails.itemName,
              hsnCode: stripped.adhocDetails.hsnCode,
              hsnDescription: stripped.adhocDetails.hsnDescription,
              quotedPricePerUnit: stripped.adhocDetails.quotedPrice,
              gstPercentage: stripped.adhocDetails.gstPercentage,
              gstAmount: stripped.adhocDetails.gstAmount,
              grandTotalWithGst: stripped.adhocDetails.grandTotalWithGst,
              quantity: stripped.adhocDetails.quantity
            };
          } else {
            stripped.confirmedPriceSummary = null;
          }

          delete stripped.adhocDetails.estimatedPrice;
          delete stripped.adhocDetails.targetPrice;
          delete stripped.adhocDetails.quotedPrice;
          delete stripped.adhocDetails.gstPercentage;
          delete stripped.adhocDetails.gstAmount;
          delete stripped.adhocDetails.grandTotalWithGst;
          if (stripped.orderType === 'adhoc') {
            delete stripped.totals;
          }
          return stripped;
        }
        return order;
      };

      // Filter pricing data from response
      if (data.products) {
        data.products = data.products.map(product => {
          const filteredProduct = { ...product.toObject ? product.toObject() : product };
          delete filteredProduct.pricing;
          delete filteredProduct.price;
          delete filteredProduct.basePrice;
          delete filteredProduct.mrp;
          delete filteredProduct.customPrice;
          return filteredProduct;
        });
      }
      
      if (data.product) {
        const filteredProduct = { ...data.product.toObject ? data.product.toObject() : data.product };
        delete filteredProduct.pricing;
        delete filteredProduct.price;
        delete filteredProduct.basePrice;
        delete filteredProduct.mrp;
        delete filteredProduct.customPrice;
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
        if (data.order.totals && data.order.orderType !== 'adhoc') {
          delete data.order.totals;
        }
        data.order = stripAdhocPrices(data.order);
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
          if (filteredOrder.orderType !== 'adhoc') {
            delete filteredOrder.totals;
          }
          return stripAdhocPrices(filteredOrder);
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

// Dynamically checks byvEnabled from DB on every request — no stale JWT values
const requireBYVEnabled = async (req, res, next) => {
  try {
    // customerId may be a populated object, a plain object, or a raw ObjectId string
    const rawCustomerId = req.user.customerId;
    const customerId = rawCustomerId?._id ?? rawCustomerId;
    if (!customerId) {
      return res.status(403).json({ error: 'Access denied. No customer associated with this account.' });
    }
    const customer = await Customer.findById(customerId).select('settings.byvEnabled');
    if (!customer || !customer.settings?.byvEnabled) {
      return res.status(403).json({ error: 'Access denied. Bring Your Own Vendor feature is not enabled for your account.' });
    }
    req.byvCustomerId = customer._id;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Failed to verify BYV access.' });
  }
};

const blockBranchAdmin = (req, res, next) => {
  if (req.user.userType === 'branch_admin' || req.user.role === 'branch_admin') {
    return res.status(403).json({ error: 'Access denied. Branch Admins cannot access vendor management.' });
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
  restrictBranchAdminAccess,
  filterBranchData,
  preventCrossBranchAccess,
  requireBYVEnabled,
  blockBranchAdmin
};