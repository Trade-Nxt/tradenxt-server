const Vendor = require('../models/Vendor');
const VendorMapping = require('../models/VendorMapping');
const VendorPricing = require('../models/VendorPricing');
const Order = require('../models/Order');

// Scoring weights (total = 100%)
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
  try {
    const eligibleVendors = [];
    
    // Get order details
    const { items, shippingAddress, totals } = order;
    const { city, state, pincode } = shippingAddress;
    
    // Get all active vendor mappings
    const vendorMappings = await VendorMapping.find({ isActive: true })
      .populate('vendorId');
    
    for (const mapping of vendorMappings) {
      const vendor = mapping.vendorId;
      
      // Skip if vendor is not active
      if (!vendor || !vendor.isActive || vendor.status !== 'active') {
        continue;
      }
      
      // Check location serviceability
      if (!mapping.canServiceLocation(city, state, pincode)) {
        continue;
      }
      
      // Check capacity
      if (!mapping.hasCapacity(totals.grandTotal)) {
        continue;
      }
      
      // Check minimum order value
      if (totals.grandTotal < mapping.minimumOrderValue) {
        continue;
      }
      
      // Check category match
      const orderCategories = await getOrderCategories(items);
      const vendorCategories = mapping.categories.map(c => c.categoryId.toString());
      const hasMatchingCategory = orderCategories.some(oc => 
        vendorCategories.includes(oc.toString())
      );
      
      if (!hasMatchingCategory) {
        continue;
      }
      
      // Vendor is eligible
      eligibleVendors.push({
        vendor,
        mapping,
        categories: mapping.categories
      });
    }
    
    return eligibleVendors;
  } catch (error) {
    console.error('Error finding eligible vendors:', error);
    throw error;
  }
}

/**
 * Score vendors based on multiple criteria
 */
async function scoreVendors(eligibleVendors, order) {
  try {
    const scoredVendors = [];
    
    for (const { vendor, mapping } of eligibleVendors) {
      // Calculate individual scores (0-100)
      const priceScore = await calculatePriceScore(vendor, order);
      const leadTimeScore = calculateLeadTimeScore(vendor, mapping);
      const deliveryScore = vendor.performance.onTimeDeliveryRate || 0;
      const ratingScore = (vendor.performance.averageRating / 5) * 100;
      const capacityScore = calculateCapacityScore(mapping);
      
      // Calculate weighted total score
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
          price: priceScore,
          leadTime: leadTimeScore,
          onTimeDelivery: deliveryScore,
          rating: ratingScore,
          capacity: capacityScore,
          total: totalScore
        }
      });
    }
    
    // Sort by total score (highest first)
    scoredVendors.sort((a, b) => b.scores.total - a.scores.total);
    
    return scoredVendors;
  } catch (error) {
    console.error('Error scoring vendors:', error);
    throw error;
  }
}

/**
 * Calculate price score (lower price = higher score)
 */
async function calculatePriceScore(vendor, order) {
  try {
    // Get vendor pricing for order items
    let totalVendorPrice = 0;
    let totalOrderPrice = order.totals.grandTotal;
    
    // For simplicity, use pricing tier as a proxy
    const tierScores = {
      competitive: 100,
      standard: 75,
      premium: 50
    };
    
    const mapping = await VendorMapping.findOne({ vendorId: vendor._id });
    return tierScores[mapping?.pricingTier] || 75;
  } catch (error) {
    return 75; // Default score
  }
}

/**
 * Calculate lead time score (shorter time = higher score)
 */
function calculateLeadTimeScore(vendor, mapping) {
  const leadTime = mapping.leadTimeDays || vendor.leadTimeDays || 7;
  
  // Score based on lead time (1 day = 100, 7 days = 50, 14+ days = 0)
  if (leadTime <= 1) return 100;
  if (leadTime <= 3) return 90;
  if (leadTime <= 5) return 75;
  if (leadTime <= 7) return 60;
  if (leadTime <= 10) return 40;
  if (leadTime <= 14) return 20;
  return 10;
}

/**
 * Calculate capacity score (more available capacity = higher score)
 */
function calculateCapacityScore(mapping) {
  const { currentOrdersToday, maxOrdersPerDay, currentValueToday, maxOrderValuePerDay } = mapping.capacity;
  
  const orderCapacityPercent = (currentOrdersToday / maxOrdersPerDay) * 100;
  const valueCapacityPercent = (currentValueToday / maxOrderValuePerDay) * 100;
  
  // Average of both percentages, inverted (less used = higher score)
  const avgUsed = (orderCapacityPercent + valueCapacityPercent) / 2;
  return 100 - avgUsed;
}

/**
 * Select the best vendor
 */
function selectBestVendor(scoredVendors) {
  if (scoredVendors.length === 0) {
    return null;
  }
  
  // Return the highest scored vendor
  return scoredVendors[0];
}

/**
 * Split order across multiple vendors if needed
 */
async function splitOrderIfNeeded(order, scoredVendors) {
  // For now, return single vendor assignment
  // TODO: Implement multi-vendor splitting logic
  const bestVendor = selectBestVendor(scoredVendors);
  
  if (!bestVendor) {
    return null;
  }
  
  return [{
    vendor: bestVendor.vendor,
    mapping: bestVendor.mapping,
    items: order.items, // All items to this vendor
    scores: bestVendor.scores
  }];
}

/**
 * Assign vendor to order
 */
async function assignVendorToOrder(order, vendorAssignment) {
  try {
    const { vendor, mapping, items } = vendorAssignment;
    
    // Reserve capacity
    await mapping.reserveCapacity(order.totals.grandTotal);
    
    // Update order with vendor assignment
    order.vendors = order.vendors || [];
    order.vendors.push({
      vendorId: vendor._id,
      vendorName: vendor.companyName,
      assignedItems: items.map(item => item._id),
      status: 'assigned',
      expectedDelivery: calculateExpectedDelivery(vendor, mapping)
    });
    
    // Update routing status
    order.routingStatus = 'assigned';
    order.routingLog = order.routingLog || [];
    order.routingLog.push({
      timestamp: new Date(),
      action: 'vendor_assigned',
      vendorId: vendor._id,
      vendorName: vendor.companyName,
      score: vendorAssignment.scores?.total
    });
    
    await order.save();
    
    return order;
  } catch (error) {
    console.error('Error assigning vendor to order:', error);
    throw error;
  }
}

/**
 * Calculate expected delivery date
 */
function calculateExpectedDelivery(vendor, mapping) {
  const leadTime = mapping.leadTimeDays || vendor.leadTimeDays || 7;
  const expectedDate = new Date();
  expectedDate.setDate(expectedDate.getDate() + leadTime);
  return expectedDate;
}

/**
 * Get order categories from items
 */
async function getOrderCategories(items) {
  const Product = require('../models/Product');
  const categories = new Set();
  
  for (const item of items) {
    const product = await Product.findById(item.productId).select('categoryId');
    if (product && product.categoryId) {
      categories.add(product.categoryId.toString());
    }
  }
  
  return Array.from(categories);
}

/**
 * Main routing function
 */
async function routeOrder(orderId) {
  try {
    const order = await Order.findById(orderId);
    
    if (!order) {
      throw new Error('Order not found');
    }
    
    // Find eligible vendors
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
      return { success: false, message: 'No eligible vendors found' };
    }
    
    // Score vendors
    const scoredVendors = await scoreVendors(eligibleVendors, order);
    
    // Split order if needed (or assign to best vendor)
    const vendorAssignments = await splitOrderIfNeeded(order, scoredVendors);
    
    if (!vendorAssignments || vendorAssignments.length === 0) {
      order.routingStatus = 'failed';
      await order.save();
      return { success: false, message: 'Failed to assign vendors' };
    }
    
    // Assign vendor(s) to order
    for (const assignment of vendorAssignments) {
      await assignVendorToOrder(order, assignment);
    }
    
    return {
      success: true,
      message: 'Order routed successfully',
      assignments: vendorAssignments.map(a => ({
        vendorId: a.vendor._id,
        vendorName: a.vendor.companyName,
        score: a.scores.total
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
