const Vendor = require('../models/Vendor');
const VendorMapping = require('../models/VendorMapping');
const VendorRateContract = require('../models/VendorRateContract');
const VendorRateCard = require('../models/VendorRateCard');
const Order = require('../models/Order');
const Product = require('../models/Product');

// Scoring weights
const WEIGHTS = {
  PRICE: 0.30,
  LEAD_TIME: 0.25,
  ON_TIME_DELIVERY: 0.20,
  RATING: 0.15,
  CAPACITY: 0.10
};

/**
 * Find eligible vendors for an order
 */
async function findEligibleVendors(order) {
  const eligibleVendors = [];

  const city = order.shippingAddress?.city || '';
  const state = order.shippingAddress?.state || '';
  const pincode = order.shippingAddress?.pincode || '';

  // Determine the main client ID (could be the order's customerId or its parent)
  const Customer = require('../models/Customer');
  let clientId = order.customerId;
  if (order.branchId) {
    const branch = await Customer.findById(order.branchId || order.customerId).select('parentCustomerId mainAdminId');
    if (branch?.parentCustomerId) clientId = branch.parentCustomerId;
    else if (branch?.mainAdminId) clientId = branch.mainAdminId;
  }

  // Only fetch vendors that belong to this client
  const clientVendors = await Vendor.find({
    ownerClientId: clientId,
    isActive: true,
    status: { $in: ['active', 'approved'] }
  }).select('_id');
  const clientVendorIds = clientVendors.map(v => v._id);

  if (clientVendorIds.length === 0) return eligibleVendors;

  const vendorMappings = await VendorMapping.find({
    vendorId: { $in: clientVendorIds },
    isActive: true
  }).populate('vendorId');

  const orderCategories = await getOrderCategories(order.items);

  for (const mapping of vendorMappings) {
    const vendor = mapping.vendorId;
    if (!vendor || !vendor.isActive || !['active', 'approved'].includes(vendor.status)) continue;

    // Location check (skip if no address provided — allow all)
    if ((city || state || pincode) && !mapping.canServiceLocation(city, state, pincode)) continue;

    // Capacity check
    if (!mapping.hasCapacity(order.totals?.grandTotal || 0)) continue;

    // Min order value
    if ((order.totals?.grandTotal || 0) < mapping.minimumOrderValue) continue;

    // Category match
    if (orderCategories.length > 0) {
      const vendorCats = mapping.categories.filter(c => c.isActive).map(c => c.categoryId.toString());
      const hasMatch = orderCategories.some(oc => vendorCats.includes(oc));
      if (!hasMatch) continue;
    }

    eligibleVendors.push({ vendor, mapping });
  }

  return eligibleVendors;
}

/**
 * Score vendors using real pricing from contracts/rate cards
 */
async function scoreVendors(eligibleVendors, order) {
  const city = order.shippingAddress?.city || '';
  const scoredVendors = [];

  // Collect all prices to normalize scoring
  const allPrices = [];

  // First pass: get prices
  const vendorPriceData = [];
  for (const { vendor, mapping } of eligibleVendors) {
    let totalVendorPrice = 0;
    let itemsWithPrice = 0;
    let priceSource = null;

    for (const item of order.items) {
      const pid = item.productId?._id || item.productId;
      let itemPrice = null;

      // Priority 1: Rate Contract
      const contract = await VendorRateContract.getActiveContract(vendor._id, pid);
      if (contract) {
        const locked = contract.getLockedPrice(pid, city);
        if (locked) {
          itemPrice = locked.price;
          if (!priceSource) priceSource = 'contract';
        }
      }

      // Priority 2: Rate Card
      if (!itemPrice) {
        const rateCard = await VendorRateCard.getActiveRateCard(vendor._id, pid);
        if (rateCard) {
          itemPrice = rateCard.getEffectivePrice(city, item.quantity || 1);
          if (!priceSource) priceSource = 'rate_card';
        }
      }

      if (itemPrice) {
        totalVendorPrice += itemPrice * (item.quantity || 1);
        itemsWithPrice++;
      }
    }

    if (totalVendorPrice > 0) allPrices.push(totalVendorPrice);

    vendorPriceData.push({
      vendor, mapping, totalVendorPrice, itemsWithPrice, priceSource,
      totalItems: order.items.length
    });
  }

  // Calculate min/max for normalization
  const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;
  const maxPrice = allPrices.length > 0 ? Math.max(...allPrices) : 1;
  const priceRange = maxPrice - minPrice || 1;

  // Second pass: score
  for (const { vendor, mapping, totalVendorPrice, itemsWithPrice, priceSource } of vendorPriceData) {
    // Price score: normalized 0-100, lower price = higher score
    let priceScore = 50; // default if no pricing
    if (totalVendorPrice > 0 && allPrices.length > 1) {
      priceScore = ((maxPrice - totalVendorPrice) / priceRange) * 100;
    } else if (totalVendorPrice > 0) {
      priceScore = 75; // only vendor with pricing
    }

    const leadTimeScore = calculateLeadTimeScore(vendor, mapping);
    const deliveryScore = vendor.performance?.onTimeDeliveryRate || 0;
    const ratingScore = ((vendor.performance?.averageRating || 0) / 5) * 100;
    const capacityScore = calculateCapacityScore(mapping);

    const totalScore = (
      priceScore * WEIGHTS.PRICE +
      leadTimeScore * WEIGHTS.LEAD_TIME +
      deliveryScore * WEIGHTS.ON_TIME_DELIVERY +
      ratingScore * WEIGHTS.RATING +
      capacityScore * WEIGHTS.CAPACITY
    );

    scoredVendors.push({
      vendor,
      mapping,
      scores: {
        price: Math.round(priceScore),
        leadTime: Math.round(leadTimeScore),
        onTimeDelivery: Math.round(deliveryScore),
        rating: Math.round(ratingScore),
        capacity: Math.round(capacityScore),
        total: Math.round(totalScore)
      },
      pricing: {
        totalVendorPrice: Math.round(totalVendorPrice * 100) / 100,
        itemsWithPrice,
        source: priceSource
      }
    });
  }

  scoredVendors.sort((a, b) => b.scores.total - a.scores.total);
  return scoredVendors;
}

function calculateLeadTimeScore(vendor, mapping) {
  const leadTime = mapping.leadTimeDays || vendor.leadTimeDays || 7;
  if (leadTime <= 1) return 100;
  if (leadTime <= 3) return 90;
  if (leadTime <= 5) return 75;
  if (leadTime <= 7) return 60;
  if (leadTime <= 10) return 40;
  if (leadTime <= 14) return 20;
  return 10;
}

function calculateCapacityScore(mapping) {
  const { currentOrdersToday, maxOrdersPerDay, currentValueToday, maxOrderValuePerDay } = mapping.capacity;
  const orderPct = maxOrdersPerDay > 0 ? (currentOrdersToday / maxOrdersPerDay) * 100 : 0;
  const valuePct = maxOrderValuePerDay > 0 ? (currentValueToday / maxOrderValuePerDay) * 100 : 0;
  return Math.max(0, 100 - (orderPct + valuePct) / 2);
}

function selectBestVendor(scoredVendors) {
  return scoredVendors.length > 0 ? scoredVendors[0] : null;
}

async function splitOrderIfNeeded(order, scoredVendors) {
  const bestVendor = selectBestVendor(scoredVendors);
  if (!bestVendor) return null;

  return [{
    vendor: bestVendor.vendor,
    mapping: bestVendor.mapping,
    items: order.items,
    scores: bestVendor.scores,
    pricing: bestVendor.pricing
  }];
}

/**
 * Assign vendor to order and auto-create VendorOrder
 */
async function assignVendorToOrder(order, vendorAssignment) {
  const { vendor, mapping, items } = vendorAssignment;

  // Reserve capacity
  await mapping.reserveCapacity(order.totals?.grandTotal || 0);

  // Update order with vendor assignment
  order.vendors = order.vendors || [];
  order.vendors.push({
    vendorId: vendor._id,
    vendorName: vendor.companyName,
    assignedItems: items.map(item => item._id),
    status: 'assigned',
    expectedDelivery: calculateExpectedDelivery(vendor, mapping)
  });

  order.routingStatus = 'assigned';
  order.assignedVendorId = vendor._id;
  order.assignedVendorName = vendor.companyName;

  // Auto-approve the order when vendor is assigned
  if (order.approvalStatus === 'pending') {
    order.approvalStatus = 'approved';
    order.approvedAt = new Date();
    order.status = 'approved';
    order.requiresApproval = false;
    if (order.approvals) {
      order.approvals.forEach(a => { if (a.status === 'pending') a.status = 'approved'; });
    }
  }

  order.routingLog = order.routingLog || [];
  order.routingLog.push({
    timestamp: new Date(),
    action: 'vendor_assigned',
    vendorId: vendor._id,
    vendorName: vendor.companyName,
    score: vendorAssignment.scores?.total,
    metadata: {
      priceSource: vendorAssignment.pricing?.source,
      totalVendorPrice: vendorAssignment.pricing?.totalVendorPrice
    }
  });

  await order.save();

  // Auto-create VendorOrder
  try {
    const vendorOrderService = require('./vendorOrderService');
    await vendorOrderService.createFromApprovedOrder(order);
  } catch (err) {
    console.error('VendorOrder creation after routing failed (non-fatal):', err.message);
  }

  return order;
}

function calculateExpectedDelivery(vendor, mapping) {
  const leadTime = mapping.leadTimeDays || vendor.leadTimeDays || 7;
  const d = new Date();
  d.setDate(d.getDate() + leadTime);
  return d;
}

async function getOrderCategories(items) {
  const categories = new Set();
  for (const item of items) {
    const pid = item.productId?._id || item.productId;
    const product = await Product.findById(pid).select('categoryId');
    if (product?.categoryId) categories.add(product.categoryId.toString());
  }
  return Array.from(categories);
}

/**
 * Main routing function
 */
async function routeOrder(orderId) {
  try {
    const order = await Order.findById(orderId);
    if (!order) throw new Error('Order not found');

    // If vendor(s) were already assigned AND order is already approved, skip
    if (order.vendors && order.vendors.length > 0 && order.routingStatus === 'assigned') {
      return {
        success: true,
        message: 'Vendor already assigned',
        eligibleCount: 1,
        assignments: order.vendors.map(v => ({
          vendorId: v.vendorId,
          vendorName: v.vendorName,
          score: null,
          pricing: null
        }))
      };
    }

    order.routingStatus = 'pending';
    order.routingAttempts = (order.routingAttempts || 0) + 1;

    const eligibleVendors = await findEligibleVendors(order);

    if (eligibleVendors.length === 0) {
      order.routingStatus = 'failed';
      order.routingLog = order.routingLog || [];
      order.routingLog.push({
        timestamp: new Date(),
        action: 'routing_failed',
        reason: 'No eligible vendors found'
      });
      await order.save();
      return { success: false, message: 'No eligible vendors found', eligibleCount: 0 };
    }

    const scoredVendors = await scoreVendors(eligibleVendors, order);
    const vendorAssignments = await splitOrderIfNeeded(order, scoredVendors);

    if (!vendorAssignments || vendorAssignments.length === 0) {
      order.routingStatus = 'failed';
      await order.save();
      return { success: false, message: 'Failed to assign vendors' };
    }

    for (const assignment of vendorAssignments) {
      await assignVendorToOrder(order, assignment);
    }

    return {
      success: true,
      message: 'Order routed successfully',
      eligibleCount: eligibleVendors.length,
      assignments: vendorAssignments.map(a => ({
        vendorId: a.vendor._id,
        vendorName: a.vendor.companyName,
        score: a.scores.total,
        pricing: a.pricing
      }))
    };
  } catch (error) {
    console.error('Error routing order:', error);
    throw error;
  }
}

module.exports = {
  findEligibleVendors,
  scoreVendors,
  selectBestVendor,
  splitOrderIfNeeded,
  assignVendorToOrder,
  routeOrder
};
