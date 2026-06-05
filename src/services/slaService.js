const VendorOrder = require('../models/VendorOrder');
const Vendor = require('../models/Vendor');
const { sendNotification } = require('./notificationService');

/**
 * SLA Levels:
 * Level 1: 2 hours after approval  → slaStatus = 'breached'
 * Level 2: 12 hours after approval → slaStatus = 'high_priority'
 * Level 3: 24 hours after approval → Auto-acknowledge + auto-accept with note
 */

const SLA_LEVEL_1_MS = 2 * 60 * 60 * 1000;   // 2 hours
const SLA_LEVEL_2_MS = 12 * 60 * 60 * 1000;  // 12 hours
const SLA_LEVEL_3_MS = 24 * 60 * 60 * 1000;  // 24 hours

/**
 * Check SLA level for a vendor order
 */
exports.checkSLALevel = (vendorOrder) => {
  const now = new Date();
  const elapsed = now - new Date(vendorOrder.assignedAt);

  if (elapsed >= SLA_LEVEL_3_MS) return 3;
  if (elapsed >= SLA_LEVEL_2_MS) return 2;
  if (elapsed >= SLA_LEVEL_1_MS) return 1;
  return 0; // on_time
};

/**
 * Process SLA for a single vendor order
 */
exports.processSLA = async (vendorOrder) => {
  // Only process orders that haven't been accepted/rejected yet
  if (!['pending', 'acknowledged'].includes(vendorOrder.vendorStatus)) return;
  if (vendorOrder.slaStatus === 'auto_accepted') return;

  const level = this.checkSLALevel(vendorOrder);

  if (level === 0) return; // Still on time

  const vendor = await Vendor.findById(vendorOrder.vendorId);
  const vendorName = vendor?.companyName || 'Unknown Vendor';

  if (level >= 3) {
    // Level 3: Auto-acknowledge and auto-accept
    await this.autoAcceptOrder(vendorOrder, vendorName);
  } else if (level === 2 && vendorOrder.slaStatus !== 'high_priority') {
    // Level 2: High Priority
    vendorOrder.slaStatus = 'high_priority';
    vendorOrder.isEscalated = true;
    vendorOrder.slaBreaches.push({
      type: 'acceptance',
      breachedAt: new Date(),
      escalationLevel: 2
    });
    await vendorOrder.save();

    await sendNotification({
      type: 'vendor_sla_breach',
      title: 'High Priority - SLA Level 2',
      message: `Order ${vendorOrder.vendorOrderNumber} from ${vendorName} has not been acknowledged/accepted for 12+ hours`,
      data: {
        vendorOrderId: vendorOrder._id,
        vendorName,
        escalationLevel: 2
      },
      priority: 'high'
    });

    // Apply minor penalty
    await this.applyPenalty(vendor, 0.2);

  } else if (level === 1 && vendorOrder.slaStatus === 'on_time') {
    // Level 1: Breached
    vendorOrder.slaStatus = 'breached';
    vendorOrder.slaBreaches.push({
      type: 'acknowledgment',
      breachedAt: new Date(),
      escalationLevel: 1
    });
    await vendorOrder.save();

    await sendNotification({
      type: 'vendor_sla_breach',
      title: 'SLA Breached - Level 1',
      message: `Order ${vendorOrder.vendorOrderNumber} from ${vendorName} has not been acknowledged for 2+ hours`,
      data: {
        vendorOrderId: vendorOrder._id,
        vendorName,
        escalationLevel: 1
      },
      priority: 'normal'
    });

    // Apply minor penalty
    await this.applyPenalty(vendor, 0.1);
  }
};

/**
 * Level 3: Auto-acknowledge and accept the order
 */
exports.autoAcceptOrder = async (vendorOrder, vendorName) => {
  const now = new Date();

  vendorOrder.vendorStatus = 'accepted';
  vendorOrder.slaStatus = 'auto_accepted';
  vendorOrder.acknowledgedAt = now;
  vendorOrder.acceptedAt = now;
  vendorOrder.isEscalated = true;
  vendorOrder.vendorNotes = 'Auto-acknowledged and accepted by system after 24 hours of no response from vendor';

  vendorOrder.slaBreaches.push({
    type: 'acceptance',
    breachedAt: now,
    escalationLevel: 3,
    resolved: true
  });

  vendorOrder.performanceMetrics = {
    ...vendorOrder.performanceMetrics,
    acknowledgmentTime: 1440, // 24 hours in minutes
    acceptanceTime: 1440
  };

  await vendorOrder.save();

  // Notify admin
  await sendNotification({
    type: 'vendor_order_auto_accepted',
    title: 'Order Auto-Accepted (SLA Level 3)',
    message: `Order ${vendorOrder.vendorOrderNumber} was auto-accepted after 24 hours of no response from ${vendorName}`,
    data: {
      vendorOrderId: vendorOrder._id,
      vendorName,
      escalationLevel: 3
    },
    priority: 'high'
  });

  // Apply penalty for non-responsiveness
  const vendor = await Vendor.findById(vendorOrder.vendorId);
  await this.applyPenalty(vendor, 0.3);
};

/**
 * Apply performance penalty to vendor rating
 */
exports.applyPenalty = async (vendor, points) => {
  if (!vendor) return;
  try {
    vendor.performance = vendor.performance || {};
    vendor.performance.averageRating = Math.max(0, (vendor.performance.averageRating || 5) - points);
    await vendor.save();
  } catch (error) {
    console.error('Error applying SLA penalty:', error.message);
  }
};

/**
 * Batch check SLA for all active vendor orders (called by cron)
 */
exports.batchCheckSLA = async () => {
  try {
    const activeOrders = await VendorOrder.find({
      vendorStatus: { $in: ['pending', 'acknowledged'] },
      slaStatus: { $ne: 'auto_accepted' },
      isActive: true
    });

    let processed = 0;
    for (const order of activeOrders) {
      await this.processSLA(order);
      processed++;
    }

    if (processed > 0) {
      console.log(`[SLA] Batch check completed. Processed ${processed} orders.`);
    }
  } catch (error) {
    console.error('[SLA] Batch check failed:', error.message);
  }
};

/**
 * Get SLA statistics for a vendor
 */
exports.getSLAStats = async (vendorId) => {
  try {
    const mongoose = require('mongoose');
    const stats = await VendorOrder.aggregate([
      { $match: { vendorId: new mongoose.Types.ObjectId(vendorId) } },
      {
        $group: {
          _id: '$slaStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    return { slaStats: stats };
  } catch (error) {
    throw new Error(`Failed to get SLA stats: ${error.message}`);
  }
};
