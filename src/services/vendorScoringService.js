const Vendor = require('../models/Vendor');
const VendorOrder = require('../models/VendorOrder');
const VendorMapping = require('../models/VendorMapping');

/**
 * Centralized Vendor Scoring Service
 * 
 * Single source of truth for vendor score calculation.
 * Score is persisted on vendor.performance.vendorScore and recalculated on each delivery.
 * All other services/controllers just read vendor.performance.vendorScore.
 */

// Lead time → score mapping
function getLeadTimeScore(days) {
  if (days <= 1) return 100;
  if (days <= 3) return 90;
  if (days <= 5) return 75;
  if (days <= 7) return 60;
  if (days <= 10) return 40;
  if (days <= 14) return 20;
  return 10;
}

/**
 * Recalculate and persist vendor score + performance metrics from VendorOrder data.
 * Call this after every delivery or status change that affects scoring.
 */
async function recalculateVendorScore(vendorId) {
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) return null;

  const orders = await VendorOrder.find({
    vendorId,
    vendorStatus: { $nin: ['rejected', 'cancelled'] }
  }).select('vendorStatus slaStatus slaBreaches').lean();

  const completedOrders = orders.filter(o => o.vendorStatus === 'delivered');
  const totalCompleted = completedOrders.length;
  const totalMeaningful = orders.length;

  const onTimeCount = completedOrders.filter(o => o.slaStatus === 'on_time').length;
  const slaBreachedCount = completedOrders.filter(o => o.slaBreaches && o.slaBreaches.length > 0).length;

  const onTimeDeliveryRate = totalCompleted > 0 ? Math.round((onTimeCount / totalCompleted) * 100) : 0;
  const slaComplianceRate = totalCompleted > 0 ? Math.round(((totalCompleted - slaBreachedCount) / totalCompleted) * 100) : 0;

  // Get lead time from mapping
  const mapping = await VendorMapping.findOne({ vendorId, isActive: true }).select('leadTimeDays').lean();
  const leadTimeDays = mapping?.leadTimeDays || vendor.leadTimeDays || 7;

  const leadTimeScore = getLeadTimeScore(leadTimeDays);
  const ratingScore = ((vendor.performance?.averageRating || 0) / 5) * 100;

  // Calculate total score — floor at 50 for vendors with completed orders
  let vendorScore;
  if (totalCompleted === 0) {
    vendorScore = 50;
  } else {
    const rawScore = Math.round(
      leadTimeScore * 0.30 +
      onTimeDeliveryRate * 0.30 +
      ratingScore * 0.20 +
      slaComplianceRate * 0.20
    );
    vendorScore = Math.max(rawScore, 50);
  }

  // Persist all metrics — use updateOne to avoid full-document validation on legacy vendors
  await Vendor.updateOne({ _id: vendor._id }, {
    $set: {
      'performance.totalOrders': totalMeaningful,
      'performance.completedOrders': totalCompleted,
      'performance.onTimeDeliveryRate': onTimeDeliveryRate,
      'performance.slaComplianceRate': slaComplianceRate,
      'performance.vendorScore': vendorScore
    }
  });

  return {
    vendorId: vendor._id,
    vendorCode: vendor.vendorCode,
    vendorScore,
    totalOrders: totalMeaningful,
    completedOrders: totalCompleted,
    onTimeDeliveryRate,
    slaComplianceRate,
    leadTimeDays,
    scores: {
      leadTime: Math.round(leadTimeScore),
      onTimeDelivery: onTimeDeliveryRate,
      rating: Math.round(ratingScore),
      sla: slaComplianceRate,
      total: vendorScore
    }
  };
}

/**
 * Get the persisted vendor score (no recalculation).
 * Returns 50 if score hasn't been calculated yet.
 */
function getVendorScore(vendor) {
  return vendor.performance?.vendorScore ?? 50;
}

/**
 * Recalculate scores for ALL active vendors. Used for migration/bulk fix.
 */
async function recalculateAllVendorScores() {
  const vendors = await Vendor.find({ isActive: true }).select('_id');
  const results = [];
  for (const v of vendors) {
    const result = await recalculateVendorScore(v._id);
    if (result) results.push(result);
  }
  return results;
}

module.exports = {
  recalculateVendorScore,
  recalculateAllVendorScores,
  getVendorScore,
  getLeadTimeScore
};
