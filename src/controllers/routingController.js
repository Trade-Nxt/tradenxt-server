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
    
    // Auto-create VendorOrder for manual assignment
    try {
      const vendorOrderService = require('../services/vendorOrderService');
      await vendorOrderService.createFromApprovedOrder(order);
    } catch (voErr) {
      console.error('VendorOrder creation after manual assignment failed:', voErr.message);
    }
    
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
    
    res.json({
      success: true,
      data: scoredVendors.map(sv => ({
        vendorId: sv.vendor._id,
        vendorCode: sv.vendor.vendorCode,
        companyName: sv.vendor.companyName,
        leadTimeDays: sv.mapping.leadTimeDays || sv.vendor.leadTimeDays,
        pricingTier: sv.mapping.pricingTier,
        performance: sv.vendor.performance,
        scores: sv.scores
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

// Split order across vendors
exports.splitOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { vendorAssignments } = req.body;
    
    // vendorAssignments format: [{ vendorId, itemIds: [] }]
    
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }
    
    order.vendors = [];
    
    for (const assignment of vendorAssignments) {
      const vendor = await Vendor.findById(assignment.vendorId);
      if (!vendor) continue;
      
      const mapping = await VendorMapping.findOne({ vendorId: vendor._id, isActive: true });
      
      // Calculate value for this assignment
      const assignedItems = order.items.filter(item => 
        assignment.itemIds.includes(item._id.toString())
      );
      const assignmentValue = assignedItems.reduce((sum, item) => sum + item.totalAmount, 0);
      
      if (mapping) {
        await mapping.reserveCapacity(assignmentValue);
      }
      
      order.vendors.push({
        vendorId: vendor._id,
        vendorName: vendor.companyName,
        assignedItems: assignment.itemIds,
        status: 'assigned',
        expectedDelivery: new Date(Date.now() + (vendor.leadTimeDays || 7) * 24 * 60 * 60 * 1000)
      });
    }
    
    order.routingStatus = 'split';
    order.routingLog = order.routingLog || [];
    order.routingLog.push({
      timestamp: new Date(),
      action: 'order_split',
      metadata: { 
        vendorCount: vendorAssignments.length,
        splitBy: req.user._id
      }
    });
    
    await order.save();
    
    // Create a VendorOrder for each vendor with only their assigned items
    try {
      const vendorOrderService = require('../services/vendorOrderService');
      const freshOrder = await Order.findById(orderId);
      await vendorOrderService.createFromApprovedOrder(freshOrder);
    } catch (voErr) {
      console.error('VendorOrder creation after split assignment failed:', voErr.message);
    }
    
    res.json({
      success: true,
      message: 'Order split across vendors',
      data: order
    });
  } catch (error) {
    console.error('Error splitting order:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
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
