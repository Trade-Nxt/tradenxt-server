const Order = require('../models/Order');
const Vendor = require('../models/Vendor');
const VendorMapping = require('../models/VendorMapping');
const {
  findEligibleVendors,
  scoreVendors,
  routeOrder
} = require('../services/routingEngine');

// Auto-assign vendor to order
exports.autoAssignVendor = async (req, res) => {
  try {
    const { orderId } = req.params;
    
    const result = await routeOrder(orderId);
    
    if (result.success) {
      res.json({
        success: true,
        message: result.message,
        data: result.assignments
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.message
      });
    }
  } catch (error) {
    console.error('Error auto-assigning vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Manual vendor assignment
exports.manualAssignVendor = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { vendorId, items } = req.body;
    
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }
    
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }

    // Block assignment if invoice setting is not configured
    const InvoiceSetting = require('../models/InvoiceSetting');
    const Customer = require('../models/Customer');
    // Resolve to main client for branch orders
    let lookupClientId = order.customerId;
    if (order.branchId) {
      const branch = await Customer.findById(order.branchId || order.customerId).select('parentCustomerId mainAdminId');
      if (branch?.parentCustomerId) lookupClientId = branch.parentCustomerId;
      else if (branch?.mainAdminId) lookupClientId = branch.mainAdminId;
    }
    const invoiceSetting = await InvoiceSetting.findOne({ customerId: lookupClientId, vendorId, isActive: true });
    if (!invoiceSetting) {
      return res.status(400).json({
        success: false,
        error: 'Cannot assign vendor — invoice setting not configured for this client-vendor pair. Configure it in Invoice Settings.'
      });
    }
    
    // Get vendor mapping for capacity reservation
    const mapping = await VendorMapping.findOne({ vendorId, isActive: true });
    if (mapping) {
      await mapping.reserveCapacity(order.totals.grandTotal);
    }
    
    // Replace existing assignment for this vendor if present, otherwise append
    order.vendors = order.vendors || [];
    const existingIdx = order.vendors.findIndex(v => v.vendorId.toString() === vendor._id.toString());
    const assignment = {
      vendorId: vendor._id,
      vendorName: vendor.companyName,
      assignedItems: items || order.items.map(item => item._id),
      status: 'assigned',
      expectedDelivery: new Date(Date.now() + (vendor.leadTimeDays || 7) * 24 * 60 * 60 * 1000)
    };
    if (existingIdx >= 0) {
      order.vendors[existingIdx] = assignment;
    } else {
      order.vendors.push(assignment);
    }
    
    order.routingStatus = 'assigned';
    order.routingLog = order.routingLog || [];
    order.routingLog.push({
      timestamp: new Date(),
      action: 'manual_assignment',
      vendorId: vendor._id,
      vendorName: vendor.companyName,
      metadata: { assignedBy: req.user._id }
    });
    
    await order.save();
    
    res.json({
      success: true,
      message: 'Vendor assigned manually',
      data: order
    });
  } catch (error) {
    console.error('Error manually assigning vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Get eligible vendors for an order
exports.getEligibleVendors = async (req, res) => {
  try {
    const { orderId } = req.params;
    
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }
    
    const eligibleVendors = await findEligibleVendors(order);
    const scoredVendors = await scoreVendors(eligibleVendors, order);

    // Read persisted vendor scores (calculated by vendorScoringService)
    const { getVendorScore } = require('../services/vendorScoringService');
    const vendorPriorityScores = {};
    for (const sv of scoredVendors) {
      vendorPriorityScores[sv.vendor._id.toString()] = getVendorScore(sv.vendor);
    }
    
    res.json({
      success: true,
      data: scoredVendors.map(sv => ({
        vendorId: sv.vendor._id,
        vendorCode: sv.vendor.vendorCode,
        companyName: sv.vendor.companyName,
        leadTimeDays: sv.mapping.leadTimeDays || sv.vendor.leadTimeDays,
        pricingTier: sv.mapping.pricingTier,
        performance: sv.vendor.performance,
        scores: sv.scores,
        priorityScore: vendorPriorityScores[sv.vendor._id.toString()] ?? sv.scores.total
      }))
    });
  } catch (error) {
    console.error('Error getting eligible vendors:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Split order across vendors — creates child orders
exports.splitOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { vendorAssignments } = req.body;
    
    // vendorAssignments format: [{ vendorId, itemIds: [] }]
    
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    // Don't split if already split
    if (order.childOrderIds && order.childOrderIds.length > 0) {
      return res.status(400).json({ success: false, error: 'Order has already been split' });
    }

    const childOrderIds = [];

    for (const assignment of vendorAssignments) {
      const vendor = await Vendor.findById(assignment.vendorId);
      if (!vendor) continue;

      // Get items for this vendor
      const assignedItems = order.items.filter(item =>
        assignment.itemIds.includes(item._id.toString())
      );
      if (assignedItems.length === 0) continue;

      // Calculate totals for this child
      const subtotal = assignedItems.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
      const totalDiscount = assignedItems.reduce((sum, item) => sum + (item.discountAmount || 0), 0);
      const taxableAmount = assignedItems.reduce((sum, item) => sum + (item.taxableAmount || 0), 0);
      const gstTotal = assignedItems.reduce((sum, item) => sum + (item.gstAmount || 0), 0);
      const grandTotal = assignedItems.reduce((sum, item) => sum + (item.totalAmount || 0), 0);

      // Create child order
      const childOrder = new Order({
        orderType: order.orderType,
        customerId: order.customerId,
        branchId: order.branchId,
        placedBy: order.placedBy,
        parentOrderId: order._id,
        assignedVendorId: vendor._id,
        assignedVendorName: vendor.companyName,
        billingAddress: order.billingAddress,
        shippingAddress: order.shippingAddress,
        branchGstin: order.branchGstin,
        gstTradeName: order.gstTradeName,
        items: assignedItems.map(item => ({
          productId: item.productId,
          sku: item.sku,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountPercent: item.discountPercent,
          discountAmount: item.discountAmount,
          taxableAmount: item.taxableAmount,
          gstRate: item.gstRate,
          gstAmount: item.gstAmount,
          totalAmount: item.totalAmount
        })),
        totals: { subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal },
        status: 'approved',
        approvalStatus: 'approved',
        requiresApproval: false,
        routingStatus: 'assigned',
        vendors: [{
          vendorId: vendor._id,
          vendorName: vendor.companyName,
          assignedItems: assignedItems.map(i => i._id),
          status: 'assigned',
          expectedDelivery: new Date(Date.now() + (vendor.leadTimeDays || 7) * 24 * 60 * 60 * 1000)
        }],
        timeline: [{
          status: 'approved',
          timestamp: new Date(),
          updatedBy: req.user._id,
          comments: `Child order created from split of ${order.orderNumber} — assigned to ${vendor.companyName}`
        }]
      });

      await childOrder.save();
      childOrderIds.push(childOrder._id);

      // Reserve vendor capacity
      const mapping = await VendorMapping.findOne({ vendorId: vendor._id, isActive: true });
      if (mapping) {
        await mapping.reserveCapacity(grandTotal);
      }
    }

    // Update parent order
    order.childOrderIds = childOrderIds;
    order.routingStatus = 'split';
    order.status = 'approved';
    order.routingLog = order.routingLog || [];
    order.routingLog.push({
      timestamp: new Date(),
      action: 'order_split',
      metadata: {
        vendorCount: vendorAssignments.length,
        childOrderIds,
        splitBy: req.user._id
      }
    });
    order.timeline.push({
      status: 'order_split',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: `Order split into ${childOrderIds.length} child orders across ${vendorAssignments.length} vendor(s)`
    });

    await order.save();

    // Deactivate any VendorOrders that were created for the parent order
    // (they are now superseded by child order VendorOrders)
    const VendorOrder = require('../models/VendorOrder');
    await VendorOrder.updateMany(
      { orderId: order._id, isActive: true },
      { $set: { isActive: false, vendorStatus: 'cancelled' } }
    );

    // Create VendorOrders for each child
    try {
      const vendorOrderService = require('../services/vendorOrderService');
      for (const childId of childOrderIds) {
        const childOrder = await Order.findById(childId);
        await vendorOrderService.createFromApprovedOrder(childOrder);
      }
    } catch (voErr) {
      console.error('VendorOrder creation after split failed:', voErr.message);
    }

    // Populate child orders for response
    const populatedParent = await Order.findById(order._id)
      .populate('childOrderIds', 'orderNumber status assignedVendorName totals');

    res.json({
      success: true,
      message: `Order split into ${childOrderIds.length} child orders`,
      data: populatedParent
    });
  } catch (error) {
    console.error('Error splitting order:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Check vendor capacity
exports.checkVendorCapacity = async (req, res) => {
  try {
    const { vendorId } = req.params;
    
    const mapping = await VendorMapping.findOne({ vendorId, isActive: true });
    
    if (!mapping) {
      return res.status(404).json({
        success: false,
        error: 'Vendor mapping not found'
      });
    }
    
    const { capacity } = mapping;
    
    res.json({
      success: true,
      data: {
        maxOrdersPerDay: capacity.maxOrdersPerDay,
        currentOrdersToday: capacity.currentOrdersToday,
        availableOrders: capacity.maxOrdersPerDay - capacity.currentOrdersToday,
        maxOrderValuePerDay: capacity.maxOrderValuePerDay,
        currentValueToday: capacity.currentValueToday,
        availableValue: capacity.maxOrderValuePerDay - capacity.currentValueToday,
        utilizationPercent: {
          orders: (capacity.currentOrdersToday / capacity.maxOrdersPerDay) * 100,
          value: (capacity.currentValueToday / capacity.maxOrderValuePerDay) * 100
        },
        lastResetDate: capacity.lastResetDate
      }
    });
  } catch (error) {
    console.error('Error checking vendor capacity:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
