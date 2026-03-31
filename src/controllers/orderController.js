const Order = require('../models/Order');
const Product = require('../models/Product');
const PricingEngine = require('../services/pricingEngine');
const BudgetService = require('../services/budgetService');
const ApprovalService = require('../services/approvalService');
const { uploadToS3 } = require('../services/fileUpload');
const { sendEmail } = require('../services/emailService');
const { ORDER_STATUS, APPROVAL_STATUS } = require('../config/constants');

const createOrder = async (req, res) => {
  try {
    const { items, locationId, deliveryAddress, purchaseOrderNumber, expectedDeliveryDate } = req.body;

    // For admin users, customerId can be provided in request body (optional)
    // For customer users, use their own customerId
    let customerId;
    if (req.user.role === 'super_admin') {
      customerId = req.body.customerId || null; // Optional for admin users
    } else {
      customerId = req.user.customerId;
    }

    // Fetch products and calculate pricing
    const CustomerProductCatalog = require('../models/CustomerProductCatalog');
    const orderItems = [];
    let subtotal = 0;
    let totalGst = 0;

    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(400).json({ 
          error: `Product ${item.productId} not found`,
          message: 'This product no longer exists. Please remove it from your cart and add fresh products.',
          productId: item.productId
        });
      }

      // Get customer-specific pricing
      const catalogEntry = await CustomerProductCatalog.findOne({
        customerId: customerId,
        productId: item.productId,
        isActive: true
      });

      const unitPrice = catalogEntry?.customPrice || product.pricing.basePrice;
      const itemSubtotal = unitPrice * item.quantity;
      const gstAmount = (itemSubtotal * product.pricing.gstRate) / 100;
      const itemTotal = itemSubtotal + gstAmount;

      subtotal += itemSubtotal;
      totalGst += gstAmount;

      orderItems.push({
        productId: product._id,
        sku: product.sku,
        name: product.name,
        quantity: item.quantity,
        unitPrice: unitPrice,
        discountPercent: 0,
        discountAmount: 0,
        taxableAmount: itemSubtotal,
        gstRate: product.pricing.gstRate,
        gstAmount: gstAmount,
        totalAmount: itemTotal
      });
    }

    const grandTotal = subtotal + totalGst;

    // Check budget only if locationId is provided
    let budgetCheck = null;
    if (locationId) {
      try {
        budgetCheck = await BudgetService.checkBudget(
          customerId,
          locationId,
          grandTotal
        );
      } catch (err) {
        // Budget check failed, continue without it
        budgetCheck = null;
      }
    }

    // All orders require approval by default
    const requiresApproval = true;
    const branchId = req.user.branchId?._id || req.user.branchId || null;

    // Create order object
    const orderData = {
      customerId: customerId,
      branchId,
      requiresApproval,
      approvalStatus: requiresApproval ? 'pending' : 'not_required',
      locationId,
      placedBy: req.user._id,
      items: orderItems,
      totals: {
        subtotal: subtotal,
        totalDiscount: 0,
        taxableAmount: subtotal,
        gstTotal: totalGst,
        grandTotal: grandTotal
      },
      budgetCheck,
      status: ORDER_STATUS.DRAFT
    };

    if (purchaseOrderNumber) {
      orderData.purchaseOrder = { number: purchaseOrderNumber };
    }

    const order = new Order(orderData);

    // Determine required approvals
    let requiredApprovals = [];
    try {
      requiredApprovals = await ApprovalService.determineApprovals(order, req.user);
      order.approvals = requiredApprovals;
    } catch (err) {
      // Approval service failed, continue without approvals
      order.approvals = [];
    }

    // Set initial status - all orders start as pending approval
    order.status = ORDER_STATUS.PENDING_APPROVAL;

    // Add initial timeline entry
    order.timeline.push({
      status: order.status,
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: 'Order created'
    });

    await order.save();

    // Update budget usage only if locationId is provided
    if (locationId) {
      await BudgetService.updateLocationBudgetUsage(customerId, locationId);
    }

    // Send approval notifications if needed
    if (requiredApprovals.length > 0) {
      // Send emails to approvers (implement as needed)
      // await sendApprovalNotifications(order, requiredApprovals);
    }

    const populatedOrder = await Order.findById(order._id)
      .populate('placedBy', 'firstName lastName email')
      .populate('items.productId', 'name sku');

    res.status(201).json({
      message: 'Order created successfully',
      order: populatedOrder
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const getOrders = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, customerId, locationId, startDate, endDate } = req.query;
    
    let query = {};

    // Role-based filtering
    if (req.user.role === 'central_admin' || req.user.role === 'branch_admin') {
      query.customerId = req.user.customerId;
      
      // Branch admin: show orders matching their branchId OR locationAccess
      if (req.user.role === 'branch_admin') {
        const orConditions = [];
        if (req.user.branchId) {
          orConditions.push({ branchId: req.user.branchId._id || req.user.branchId });
        }
        if (req.user.locationAccess?.length > 0) {
          orConditions.push({ locationId: { $in: req.user.locationAccess.map(l => l.locationId) } });
        }
        if (orConditions.length > 0) {
          query.$or = orConditions;
        }
      }
    }

    // Admin can filter by customer
    if ((req.user.role === 'super_admin') && customerId) {
      query.customerId = customerId;
    }

    // Hide orders pending central admin approval from super admin and others
    // Only central_admin (via pending approvals page) and the branch admin who placed it can see these
    if (req.user.role === 'super_admin') {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { requiresApproval: false },
          { approvalStatus: { $ne: 'pending' } },
          { 'approvals': { $not: { $elemMatch: { approverRole: 'central_admin', status: 'pending' } } } }
        ]
      });
    }

    if (status) query.status = status;
    if (locationId) query.locationId = locationId;
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    // For central_admin, include approvals so frontend can show approve/reject buttons
    const selectFields = req.user.role === 'central_admin' ? '-timeline' : '-timeline -approvals';

    const orders = await Order.find(query)
      .populate('customerId', 'companyName customerCode')
      .populate('placedBy', 'firstName lastName')
      .select(selectFields)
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

const getOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('customerId', 'companyName customerCode')
      .populate('placedBy', 'firstName lastName email')
      .populate('items.productId', 'name sku images');

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Hide orders pending central admin approval from super admin
    if (req.user.role === 'super_admin' && order.requiresApproval && order.approvalStatus === 'pending') {
      const hasPendingCentralApproval = order.approvals.some(
        a => a.approverRole === 'central_admin' && a.status === 'pending'
      );
      if (hasPendingCentralApproval) {
        return res.status(404).json({ error: 'Order not found' });
      }
    }

    // Manually populate approvals and timeline, handling hardcoded admin
    const populatedOrder = order.toObject();
    
    // Populate approvals
    for (let i = 0; i < populatedOrder.approvals.length; i++) {
      const approval = populatedOrder.approvals[i];
      if (approval.approverId && approval.approverId !== 'admin') {
        try {
          const User = require('../models/User');
          const approver = await User.findById(approval.approverId).select('firstName lastName email role');
          if (approver) {
            populatedOrder.approvals[i].approverId = approver;
          }
        } catch (err) {
          // Keep original approverId if population fails
        }
      } else if (approval.approverId === 'admin') {
        populatedOrder.approvals[i].approverId = {
          _id: 'admin',
          firstName: 'TradeNXT',
          lastName: 'Admin',
          email: 'admin@tradenxt.com',
          role: 'super_admin'
        };
      }
    }

    // Populate timeline
    for (let i = 0; i < populatedOrder.timeline.length; i++) {
      const entry = populatedOrder.timeline[i];
      if (entry.updatedBy && entry.updatedBy !== 'admin') {
        try {
          const User = require('../models/User');
          const user = await User.findById(entry.updatedBy).select('firstName lastName');
          if (user) {
            populatedOrder.timeline[i].updatedBy = user;
          }
        } catch (err) {
          // Keep original updatedBy if population fails
        }
      } else if (entry.updatedBy === 'admin') {
        populatedOrder.timeline[i].updatedBy = {
          _id: 'admin',
          firstName: 'TradeNXT',
          lastName: 'Admin'
        };
      }
    }

    // Populate approvedBy
    if (populatedOrder.approvedBy === 'admin') {
      populatedOrder.approvedBy = {
        _id: 'admin',
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com',
        role: 'super_admin'
      };
    } else if (populatedOrder.approvedBy) {
      try {
        const User = require('../models/User');
        const approver = await User.findById(populatedOrder.approvedBy).select('firstName lastName email role');
        if (approver) {
          populatedOrder.approvedBy = approver;
        }
      } catch (err) {
        // Keep original approvedBy if population fails
      }
    }

    res.json({ order: populatedOrder });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const approveOrder = async (req, res) => {
  try {
    const { comments } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const result = await ApprovalService.processApproval(
      order,
      req.user._id,
      APPROVAL_STATUS.APPROVED,
      comments
    );

    res.json(result);

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const rejectOrder = async (req, res) => {
  try {
    const { comments, rejectionReason } = req.body;
    // Accept either 'comments' or 'rejectionReason' from the request body
    const reason = comments || rejectionReason;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!reason) {
      return res.status(400).json({ error: 'Comments are required for rejection' });
    }

    const result = await ApprovalService.processApproval(
      order,
      req.user._id,
      APPROVAL_STATUS.REJECTED,
      reason
    );

    res.json(result);

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { status, comments } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Check delivery proof before marking as delivered
    if (status === ORDER_STATUS.DELIVERED && !order.deliveryProof?.imageUrl) {
      return res.status(400).json({ 
        error: 'Delivery proof photo is required before marking order as delivered' 
      });
    }

    // Validate status transition
    const validTransitions = {
      [ORDER_STATUS.APPROVED]: [ORDER_STATUS.PROCESSING],
      [ORDER_STATUS.PROCESSING]: [ORDER_STATUS.PARTIALLY_SHIPPED, ORDER_STATUS.SHIPPED],
      [ORDER_STATUS.PARTIALLY_SHIPPED]: [ORDER_STATUS.SHIPPED],
      [ORDER_STATUS.SHIPPED]: [ORDER_STATUS.DELIVERED]
    };

    if (!validTransitions[order.status]?.includes(status)) {
      return res.status(400).json({ 
        error: `Invalid status transition from ${order.status} to ${status}` 
      });
    }

    order.status = status;
    order._updatedBy = req.user._id;
    order._statusComment = comments || `Status updated to ${status}`;

    await order.save();

    res.json({
      message: 'Order status updated successfully',
      order: { id: order._id, status: order.status }
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const assignVendor = async (req, res) => {
  try {
    const { vendorId, vendorName, itemIds, expectedDelivery } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Validate item IDs
    const validItemIds = order.items.map(item => item._id.toString());
    const invalidItems = itemIds.filter(id => !validItemIds.includes(id));
    
    if (invalidItems.length > 0) {
      return res.status(400).json({ 
        error: 'Invalid item IDs', 
        invalidItems 
      });
    }

    // Add vendor assignment
    order.vendors.push({
      vendorId,
      vendorName,
      assignedItems: itemIds,
      expectedDelivery: expectedDelivery ? new Date(expectedDelivery) : null
    });

    // Add timeline entry
    order.timeline.push({
      status: 'vendor_assigned',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: `Vendor ${vendorName} assigned to ${itemIds.length} items`,
      metadata: { vendorId, itemCount: itemIds.length }
    });

    await order.save();

    res.json({
      message: 'Vendor assigned successfully',
      vendorAssignment: order.vendors[order.vendors.length - 1]
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const uploadOrderDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const uploadResult = await uploadToS3(req.file, `orders/${order.orderNumber}`);
    
    if (req.body.documentType === 'purchase_order') {
      order.purchaseOrder.document = uploadResult.filePath;
      order.purchaseOrder.uploadedAt = new Date();
    }

    await order.save();

    res.json({
      message: 'Document uploaded successfully',
      document: {
        fileName: uploadResult.fileName,
        filePath: uploadResult.filePath
      }
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const { reason } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Only allow cancellation for certain statuses
    const cancellableStatuses = [
      ORDER_STATUS.DRAFT,
      ORDER_STATUS.PENDING_APPROVAL,
      ORDER_STATUS.APPROVED
    ];

    if (!cancellableStatuses.includes(order.status)) {
      return res.status(400).json({ 
        error: `Cannot cancel order with status: ${order.status}` 
      });
    }

    order.status = ORDER_STATUS.CANCELLED;
    order._updatedBy = req.user._id;
    order._statusComment = reason || 'Order cancelled';

    await order.save();

    // Update budget usage only if locationId exists
    if (order.locationId) {
      await BudgetService.updateLocationBudgetUsage(order.customerId, order.locationId);
    }

    res.json({
      message: 'Order cancelled successfully',
      order: { id: order._id, status: order.status }
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const uploadDeliveryProof = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image uploaded' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== ORDER_STATUS.SHIPPED) {
      return res.status(400).json({ error: 'Order must be in shipped status to upload delivery proof' });
    }

    const uploadResult = await uploadToS3(req.file, `delivery-proofs/${order.orderNumber}`);
    
    order.deliveryProof = {
      imageUrl: uploadResult.url,
      uploadedBy: req.user._id,
      uploadedAt: new Date()
    };

    order.timeline.push({
      status: 'delivery_proof_uploaded',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: 'Delivery proof uploaded'
    });

    await order.save({ validateModifiedOnly: true });

    res.json({
      message: 'Delivery proof uploaded successfully',
      deliveryProof: order.deliveryProof
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Validate cart items
const validateCartItems = async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required' });
    }

    const validationResults = [];
    const CustomerProductCatalog = require('../models/CustomerProductCatalog');
    const customerId = req.user.customerId;

    for (const item of items) {
      const product = await Product.findById(item.productId);
      
      if (!product) {
        validationResults.push({
          productId: item.productId,
          valid: false,
          error: 'Product not found',
          message: 'This product no longer exists in the catalog'
        });
        continue;
      }

      // Check if product is in customer's catalog
      const catalogEntry = await CustomerProductCatalog.findOne({
        customerId: customerId,
        productId: item.productId,
        isActive: true
      });

      if (!catalogEntry && customerId) {
        validationResults.push({
          productId: item.productId,
          valid: false,
          error: 'Product not in your catalog',
          message: 'This product is not available for your company'
        });
        continue;
      }

      // Product is valid
      validationResults.push({
        productId: item.productId,
        valid: true,
        product: {
          _id: product._id,
          name: product.name,
          sku: product.sku,
          price: catalogEntry?.customPrice || product.pricing.basePrice,
          inStock: product.inventory?.stockStatus === 'in_stock'
        }
      });
    }

    const invalidItems = validationResults.filter(r => !r.valid);
    const allValid = invalidItems.length === 0;

    res.json({
      valid: allValid,
      items: validationResults,
      invalidCount: invalidItems.length,
      message: allValid 
        ? 'All cart items are valid' 
        : `${invalidItems.length} item(s) in your cart are no longer available`
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  createOrder,
  getOrders,
  getOrder,
  approveOrder,
  rejectOrder,
  updateOrderStatus,
  assignVendor,
  uploadOrderDocument,
  cancelOrder,
  uploadDeliveryProof,
  validateCartItems
};