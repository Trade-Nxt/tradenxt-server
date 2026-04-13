const VendorOrder = require('../models/VendorOrder');
const Vendor = require('../models/Vendor');
const { sendNotification } = require('./notificationService');
const vendorOrderService = require('./vendorOrderService');

/**
 * Calculate SLA deadlines for vendor order
 */
exports.calculateSLA = (vendorOrder) => {
  const sla = {
    acknowledgmentDeadline: new Date(vendorOrder.assignedAt.getTime() + 2 * 60 * 60 * 1000), // 2 hours
    acceptanceDeadline: new Date(vendorOrder.assignedAt.getTime() + 4 * 60 * 60 * 1000), // 4 hours
    deliveryDeadline: vendorOrder.expectedDeliveryDate
  };
  
  return sla;
};

/**
 * Check if SLA is breached
 */
exports.checkSLABreach = async (vendorOrder) => {
  const now = new Date();
  let breached = false;
  let breachType = null;
  
  // Check acknowledgment SLA
  if (vendorOrder.vendorStatus === 'pending' && now > vendorOrder.acknowledgmentDeadline) {
    breached = true;
    breachType = 'acknowledgment';
  }
  
  // Check acceptance SLA
  if (vendorOrder.vendorStatus === 'acknowledged' && now > vendorOrder.acceptanceDeadline) {
    breached = true;
    breachType = 'acceptance';
  }
  
  // Check delivery SLA
  if (['accepted', 'packing', 'dispatched'].includes(vendorOrder.vendorStatus) && 
      vendorOrder.expectedDeliveryDate && now > vendorOrder.expectedDeliveryDate) {
    breached = true;
    breachType = 'delivery';
  }
  
  return { breached, breachType };
};

/**
 * Send SLA reminder before deadline
 */
exports.sendSLAReminder = async (vendorOrder) => {
  try {
    const vendor = await Vendor.findById(vendorOrder.vendorId);
    
    if (!vendor) {
      return;
    }
    
    let reminderMessage = '';
    let deadlineType = '';
    
    const now = new Date();
    const oneHourBefore = 60 * 60 * 1000;
    
    // Check which deadline is approaching
    if (vendorOrder.vendorStatus === 'pending' && 
        now > new Date(vendorOrder.acknowledgmentDeadline.getTime() - oneHourBefore)) {
      deadlineType = 'acknowledgment';
      reminderMessage = `Please acknowledge order ${vendorOrder.vendorOrderNumber} within 1 hour`;
    } else if (vendorOrder.vendorStatus === 'acknowledged' && 
               now > new Date(vendorOrder.acceptanceDeadline.getTime() - oneHourBefore)) {
      deadlineType = 'acceptance';
      reminderMessage = `Please accept or reject order ${vendorOrder.vendorOrderNumber} within 1 hour`;
    }
    
    if (reminderMessage) {
      await sendNotification({
        userId: vendor.contactPerson?.userId,
        type: 'vendor_sla_reminder',
        title: 'SLA Reminder',
        message: reminderMessage,
        data: {
          vendorOrderId: vendorOrder._id,
          vendorOrderNumber: vendorOrder.vendorOrderNumber,
          deadlineType: deadlineType
        },
        priority: 'high'
      });
    }
  } catch (error) {
    console.error('Error sending SLA reminder:', error);
  }
};

/**
 * Escalate to admin on SLA breach
 */
exports.escalateToAdmin = async (vendorOrder, breachType) => {
  try {
    const vendor = await Vendor.findById(vendorOrder.vendorId);
    
    // Determine escalation level based on time elapsed
    const now = new Date();
    let escalationLevel = 1;
    let deadline;
    
    if (breachType === 'acknowledgment') {
      deadline = vendorOrder.acknowledgmentDeadline;
    } else if (breachType === 'acceptance') {
      deadline = vendorOrder.acceptanceDeadline;
    } else {
      deadline = vendorOrder.expectedDeliveryDate;
    }
    
    const hoursElapsed = (now - deadline) / (1000 * 60 * 60);
    
    if (hoursElapsed > 4) {
      escalationLevel = 4; // Auto re-route
    } else if (hoursElapsed > 2) {
      escalationLevel = 3; // Major escalation
    } else if (hoursElapsed > 0) {
      escalationLevel = 2; // Warning
    }
    
    // Update vendor order
    vendorOrder.slaStatus = 'breached';
    vendorOrder.isEscalated = true;
    vendorOrder.slaBreaches.push({
      type: breachType,
      breachedAt: now,
      escalationLevel: escalationLevel
    });
    await vendorOrder.save();
    
    // Send escalation notification
    await sendNotification({
      type: 'vendor_sla_breach',
      title: `SLA Breach - Level ${escalationLevel}`,
      message: `Order ${vendorOrder.vendorOrderNumber} has breached ${breachType} SLA`,
      data: {
        vendorOrderId: vendorOrder._id,
        vendorName: vendor?.companyName,
        breachType: breachType,
        escalationLevel: escalationLevel,
        hoursElapsed: Math.floor(hoursElapsed)
      },
      priority: 'urgent'
    });
    
    // Auto re-route if level 4
    if (escalationLevel === 4) {
      await this.triggerReRouting(vendorOrder);
    }
    
    // Apply performance penalty
    await this.applyPenalty(vendor, vendorOrder, breachType);
    
  } catch (error) {
    console.error('Error escalating to admin:', error);
  }
};

/**
 * Trigger re-routing to another vendor
 */
exports.triggerReRouting = async (vendorOrder) => {
  try {
    // Mark current vendor order as cancelled
    vendorOrder.vendorStatus = 'cancelled';
    vendorOrder.vendorNotes = 'Auto-cancelled due to SLA breach';
    await vendorOrder.save();
    
    // Notify admin to manually re-route
    // TODO: Integrate with routing engine to auto re-route
    await sendNotification({
      type: 'vendor_order_reroute_required',
      title: 'Re-routing Required',
      message: `Order ${vendorOrder.vendorOrderNumber} needs to be re-routed to another vendor`,
      data: {
        vendorOrderId: vendorOrder._id,
        originalOrderId: vendorOrder.orderId
      },
      priority: 'urgent'
    });
    
  } catch (error) {
    console.error('Error triggering re-routing:', error);
  }
};

/**
 * Apply performance penalty to vendor
 */
exports.applyPenalty = async (vendor, vendorOrder, breachType) => {
  try {
    if (!vendor) {
      return;
    }
    
    // Reduce vendor rating based on breach type
    let penaltyPoints = 0;
    
    if (breachType === 'acknowledgment') {
      penaltyPoints = 0.1;
    } else if (breachType === 'acceptance') {
      penaltyPoints = 0.2;
    } else if (breachType === 'delivery') {
      penaltyPoints = 0.5;
    }
    
    vendor.performance.averageRating = Math.max(0, vendor.performance.averageRating - penaltyPoints);
    
    // Reduce on-time delivery rate
    if (breachType === 'delivery') {
      const totalOrders = vendor.performance.totalOrders || 1;
      vendor.performance.onTimeDeliveryRate = 
        ((vendor.performance.onTimeDeliveryRate * totalOrders) - 10) / totalOrders;
      vendor.performance.onTimeDeliveryRate = Math.max(0, vendor.performance.onTimeDeliveryRate);
    }
    
    await vendor.save();
    
  } catch (error) {
    console.error('Error applying penalty:', error);
  }
};

/**
 * Batch check SLA for all active vendor orders
 */
exports.batchCheckSLA = async () => {
  try {
    const activeOrders = await VendorOrder.find({
      vendorStatus: { $in: ['pending', 'acknowledged', 'accepted', 'packing', 'dispatched'] },
      isActive: true
    }).populate('vendorId');
    
    const now = new Date();
    const oneHourBefore = 60 * 60 * 1000;
    
    for (const order of activeOrders) {
      // Send reminders
      if (order.vendorStatus === 'pending' && 
          now > new Date(order.acknowledgmentDeadline.getTime() - oneHourBefore) &&
          now < order.acknowledgmentDeadline) {
        await this.sendSLAReminder(order);
      }
      
      if (order.vendorStatus === 'acknowledged' && 
          now > new Date(order.acceptanceDeadline.getTime() - oneHourBefore) &&
          now < order.acceptanceDeadline) {
        await this.sendSLAReminder(order);
      }
      
      // Check for breaches
      const { breached, breachType } = await this.checkSLABreach(order);
      
      if (breached && order.slaStatus !== 'breached') {
        await this.escalateToAdmin(order, breachType);
      }
    }
    
    console.log(`SLA batch check completed. Checked ${activeOrders.length} orders.`);
    
  } catch (error) {
    console.error('Error in batch SLA check:', error);
  }
};

/**
 * Get SLA statistics
 */
exports.getSLAStats = async (vendorId) => {
  try {
    const stats = await VendorOrder.aggregate([
      { $match: { vendorId: mongoose.Types.ObjectId(vendorId) } },
      {
        $group: {
          _id: '$slaStatus',
          count: { $sum: 1 },
          avgAcknowledgmentTime: { $avg: '$performanceMetrics.acknowledgmentTime' },
          avgAcceptanceTime: { $avg: '$performanceMetrics.acceptanceTime' },
          avgFulfillmentTime: { $avg: '$performanceMetrics.fulfillmentTime' }
        }
      }
    ]);
    
    const breachStats = await VendorOrder.aggregate([
      { $match: { vendorId: mongoose.Types.ObjectId(vendorId) } },
      { $unwind: '$slaBreaches' },
      {
        $group: {
          _id: '$slaBreaches.type',
          count: { $sum: 1 },
          avgEscalationLevel: { $avg: '$slaBreaches.escalationLevel' }
        }
      }
    ]);
    
    return {
      slaStats: stats,
      breachStats: breachStats
    };
  } catch (error) {
    throw new Error(`Failed to get SLA stats: ${error.message}`);
  }
};
