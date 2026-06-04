const VendorOrder = require('../models/VendorOrder');
const Order = require('../models/Order');
const Vendor = require('../models/Vendor');
const { sendNotification } = require('./notificationService');

/**
 * Create VendorOrder(s) from order.vendors[] assignments.
 * Handles both single-vendor and split-order scenarios.
 * Each vendor only sees the items assigned to them.
 * Returns array of created VendorOrders.
 */
exports.createFromApprovedOrder = async (order) => {
  try {
    if (!order.vendors || order.vendors.length === 0) return [];

    const created = [];

    for (const assignment of order.vendors) {
      // Skip if a VendorOrder already exists for this vendor+order pair
      const existing = await VendorOrder.findOne({ orderId: order._id, vendorId: assignment.vendorId });
      if (existing) { created.push(existing); continue; }

      const vendor = await Vendor.findById(assignment.vendorId);
      if (!vendor) continue;

      // Only include items explicitly assigned to this vendor
      const assignedItemIds = (assignment.assignedItems || []).map(id => id.toString());
      const assignedOrderItems = assignedItemIds.length > 0
        ? order.items.filter(item => assignedItemIds.includes(item._id.toString()))
        : order.items; // fallback: single vendor gets all items

      const items = assignedOrderItems.map(item => ({
        productId: item.productId,
        productName: item.name,
        sku: item.sku,
        quantity: item.quantity,
        unit: 'pcs',
        unitPrice: item.unitPrice,
        totalPrice: item.totalAmount
      }));

      const totalAmount = items.reduce((sum, item) => sum + (item.totalPrice || 0), 0);

      const vendorOrder = new VendorOrder({
        orderId: order._id,
        vendorId: vendor._id,
        items,
        totalAmount,
        deliveryAddress: {
          branchName: '',
          addressLine1: order.shippingAddress?.addressLine1 || '',
          addressLine2: order.shippingAddress?.addressLine2 || '',
          city: order.shippingAddress?.city || '',
          state: order.shippingAddress?.state || '',
          pincode: order.shippingAddress?.pincode || '',
          contactPerson: '',
          contactPhone: ''
        },
        vendorStatus: 'pending',
        assignedAt: new Date()
      });

      await vendorOrder.save();

      vendor.performance.totalOrders += 1;
      await vendor.save();

      await sendNotification({
        userId: vendor.contactPerson?.userId,
        type: 'vendor_order_assigned',
        title: 'New Order Assigned',
        message: `Order ${vendorOrder.vendorOrderNumber} has been assigned to you`,
        data: { vendorOrderId: vendorOrder._id, vendorOrderNumber: vendorOrder.vendorOrderNumber }
      });

      created.push(vendorOrder);
    }

    return created;
  } catch (error) {
    console.error('Failed to create vendor order(s) from approved order:', error.message);
    return [];
  }
};

/**
 * Create vendor order from main order
 */
exports.createVendorOrder = async (order, vendor, items) => {
  try {
    // Calculate total amount for assigned items
    const totalAmount = items.reduce((sum, item) => sum + (item.totalPrice || 0), 0);
    
    // Create vendor order
    const vendorOrder = new VendorOrder({
      orderId: order._id,
      vendorId: vendor._id,
      items: items,
      totalAmount: totalAmount,
      deliveryAddress: {
        branchName: order.branchId?.name || '',
        addressLine1: order.deliveryAddress?.addressLine1 || '',
        addressLine2: order.deliveryAddress?.addressLine2 || '',
        city: order.deliveryAddress?.city || '',
        state: order.deliveryAddress?.state || '',
        pincode: order.deliveryAddress?.pincode || '',
        contactPerson: order.deliveryAddress?.contactPerson || '',
        contactPhone: order.deliveryAddress?.contactPhone || ''
      },
      vendorStatus: 'pending',
      assignedAt: new Date()
    });
    
    await vendorOrder.save();
    
    // Send notification to vendor
    await sendNotification({
      userId: vendor.contactPerson?.userId,
      type: 'vendor_order_assigned',
      title: 'New Order Assigned',
      message: `Order ${vendorOrder.vendorOrderNumber} has been assigned to you`,
      data: {
        vendorOrderId: vendorOrder._id,
        vendorOrderNumber: vendorOrder.vendorOrderNumber
      }
    });
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to create vendor order: ${error.message}`);
  }
};

/**
 * Vendor acknowledges receipt of order
 */
exports.acknowledgeOrder = async (vendorOrderId, vendorId) => {
  try {
    const vendorOrder = await VendorOrder.findOne({
      _id: vendorOrderId,
      vendorId: vendorId
    });
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found or access denied');
    }
    
    if (vendorOrder.vendorStatus !== 'pending') {
      throw new Error('Order has already been acknowledged');
    }
    
    const now = new Date();
    const acknowledgmentTime = Math.floor((now - vendorOrder.assignedAt) / 60000); // in minutes
    
    vendorOrder.vendorStatus = 'acknowledged';
    vendorOrder.acknowledgedAt = now;
    vendorOrder.performanceMetrics.acknowledgmentTime = acknowledgmentTime;
    
    // Check SLA
    if (now > vendorOrder.acknowledgmentDeadline) {
      vendorOrder.slaStatus = 'breached';
      vendorOrder.slaBreaches.push({
        type: 'acknowledgment',
        breachedAt: now,
        escalationLevel: 1
      });
    }
    
    await vendorOrder.save();
    
    // Notify admin
    await sendNotification({
      type: 'vendor_order_acknowledged',
      title: 'Order Acknowledged',
      message: `Vendor has acknowledged order ${vendorOrder.vendorOrderNumber}`,
      data: { vendorOrderId: vendorOrder._id }
    });
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to acknowledge order: ${error.message}`);
  }
};

/**
 * Vendor accepts order with expected delivery date
 */
exports.acceptOrder = async (vendorOrderId, vendorId, expectedDate, notes) => {
  try {
    const vendorOrder = await VendorOrder.findOne({
      _id: vendorOrderId,
      vendorId: vendorId
    });
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found or access denied');
    }
    
    if (vendorOrder.vendorStatus !== 'acknowledged') {
      throw new Error('Order must be acknowledged before acceptance');
    }
    
    const now = new Date();
    const acceptanceTime = Math.floor((now - vendorOrder.acknowledgedAt) / 60000); // in minutes
    
    vendorOrder.vendorStatus = 'accepted';
    vendorOrder.acceptedAt = now;
    vendorOrder.expectedDeliveryDate = new Date(expectedDate);
    vendorOrder.vendorNotes = notes;
    vendorOrder.performanceMetrics.acceptanceTime = acceptanceTime;
    
    // Check SLA
    if (now > vendorOrder.acceptanceDeadline) {
      vendorOrder.slaStatus = 'breached';
      vendorOrder.slaBreaches.push({
        type: 'acceptance',
        breachedAt: now,
        escalationLevel: 1
      });
    }
    
    await vendorOrder.save();

    // Update main order to 'processing' only when ALL vendor orders are accepted
    const order = await Order.findById(vendorOrder.orderId);
    if (order) {
      const allVendorOrders = await VendorOrder.find({ orderId: order._id });
      const allAccepted = allVendorOrders.every(vo =>
        ['accepted', 'packing', 'dispatched', 'delivered'].includes(vo.vendorStatus)
      );
      if (allAccepted && order.status !== 'processing') {
        order.status = 'processing';
        order._statusComment = 'All vendors accepted — moved to processing';
        await order.save();
      }
    }

    // Notify admin
    await sendNotification({
      type: 'vendor_order_accepted',
      title: 'Order Accepted',
      message: `Vendor has accepted order ${vendorOrder.vendorOrderNumber}`,
      data: {
        vendorOrderId: vendorOrder._id,
        expectedDeliveryDate: expectedDate
      }
    });
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to accept order: ${error.message}`);
  }
};

/**
 * Vendor rejects order with reason
 */
exports.rejectOrder = async (vendorOrderId, vendorId, reason, details) => {
  try {
    const vendorOrder = await VendorOrder.findOne({
      _id: vendorOrderId,
      vendorId: vendorId
    }).populate('orderId');
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found or access denied');
    }
    
    if (!['pending', 'acknowledged'].includes(vendorOrder.vendorStatus)) {
      throw new Error('Order cannot be rejected at this stage');
    }
    
    vendorOrder.vendorStatus = 'rejected';
    vendorOrder.rejectedAt = new Date();
    vendorOrder.rejectionReason = reason;
    vendorOrder.rejectionDetails = details;
    
    await vendorOrder.save();
    
    // Update vendor performance metrics
    const vendor = await Vendor.findById(vendorId);
    if (vendor) {
      vendor.performance.cancelledOrders += 1;
      await vendor.save();
    }
    
    // Notify admin for re-routing
    await sendNotification({
      type: 'vendor_order_rejected',
      title: 'Order Rejected',
      message: `Vendor has rejected order ${vendorOrder.vendorOrderNumber}`,
      data: {
        vendorOrderId: vendorOrder._id,
        reason: reason,
        details: details,
        orderId: vendorOrder.orderId._id
      },
      priority: 'high'
    });
    
    // TODO: Trigger re-routing engine
    // This will be implemented when routing service is integrated
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to reject order: ${error.message}`);
  }
};

/**
 * Update vendor order status
 */
exports.updateStatus = async (vendorOrderId, vendorId, status, notes, updatedBy) => {
  try {
    const vendorOrder = await VendorOrder.findOne({
      _id: vendorOrderId,
      vendorId: vendorId
    });
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found or access denied');
    }
    
    const validTransitions = {
      'accepted': ['packing', 'dispatched'],
      'packing': ['dispatched'],
      'dispatched': ['delivered'],
    };
    
    if (!validTransitions[vendorOrder.vendorStatus]?.includes(status)) {
      throw new Error(`Invalid status transition from ${vendorOrder.vendorStatus} to ${status}`);
    }

    // Require delivery proof before marking as delivered
    if (status === 'delivered') {
      const hasPOD = vendorOrder.documents.some(d => d.type === 'pod');
      if (!hasPOD) {
        throw new Error('Delivery proof is required before marking order as delivered. Please upload a POD first.');
      }
    }
    
    vendorOrder.vendorStatus = status;
    vendorOrder.vendorNotes = notes;

    // Save first so the all-vendors query below sees the updated status
    await vendorOrder.save();

    // Sync status back to main Order only when ALL vendor orders reach that stage
    const order = await Order.findById(vendorOrder.orderId);
    if (order) {
      const statusMap = { packing: 'processing', dispatched: 'shipped', delivered: 'delivered' };
      const mainStatus = statusMap[status];
      if (mainStatus) {
        const allVendorOrders = await VendorOrder.find({ orderId: order._id });
        const reached = { packing: ['packing','dispatched','delivered'], dispatched: ['dispatched','delivered'], delivered: ['delivered'] };
        const allReached = allVendorOrders.every(vo => reached[status]?.includes(vo.vendorStatus));
        if (allReached && order.status !== mainStatus) {
          order.status = mainStatus;
          order._updatedBy = updatedBy;
          order._statusComment = `Status updated to ${mainStatus} by vendor`;
          await order.save();
        }
      }
    }

    // Update delivery date and performance metrics if delivered
    if (status === 'delivered') {
      vendorOrder.actualDeliveryDate = new Date();
      const fulfillmentTime = Math.floor(
        (vendorOrder.actualDeliveryDate - vendorOrder.acceptedAt) / (1000 * 60 * 60 * 24)
      );
      vendorOrder.performanceMetrics.fulfillmentTime = fulfillmentTime;
      vendorOrder.performanceMetrics.onTimeDelivery =
        vendorOrder.actualDeliveryDate <= vendorOrder.expectedDeliveryDate;
      await vendorOrder.save();

      const vendor = await Vendor.findById(vendorId);
      if (vendor) {
        vendor.performance.completedOrders += 1;
        const totalCompleted = vendor.performance.completedOrders;
        const onTimeCount = vendorOrder.performanceMetrics.onTimeDelivery ? 1 : 0;
        vendor.performance.onTimeDeliveryRate =
          ((vendor.performance.onTimeDeliveryRate * (totalCompleted - 1)) + (onTimeCount * 100)) / totalCompleted;
        await vendor.save();
      }
    }

    // Notify admin
    await sendNotification({
      type: 'vendor_order_status_updated',
      title: 'Order Status Updated',
      message: `Order ${vendorOrder.vendorOrderNumber} status changed to ${status}`,
      data: {
        vendorOrderId: vendorOrder._id,
        status: status
      }
    });
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to update status: ${error.message}`);
  }
};

/**
 * Upload document for vendor order
 */
exports.uploadDocument = async (vendorOrderId, vendorId, documentData) => {
  try {
    const vendorOrder = await VendorOrder.findOne({
      _id: vendorOrderId,
      vendorId: vendorId
    });
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found or access denied');
    }
    
    vendorOrder.documents.push(documentData);
    await vendorOrder.save();
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to upload document: ${error.message}`);
  }
};

/**
 * Check SLA status for vendor order
 */
exports.checkSLA = async (vendorOrderId) => {
  try {
    const vendorOrder = await VendorOrder.findById(vendorOrderId);
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found');
    }
    
    const now = new Date();
    let slaStatus = 'on_time';
    
    // Check acknowledgment SLA
    if (vendorOrder.vendorStatus === 'pending' && now > vendorOrder.acknowledgmentDeadline) {
      slaStatus = 'breached';
    }
    
    // Check acceptance SLA
    if (vendorOrder.vendorStatus === 'acknowledged' && now > vendorOrder.acceptanceDeadline) {
      slaStatus = 'breached';
    }
    
    // Check delivery SLA
    if (['accepted', 'packing', 'dispatched'].includes(vendorOrder.vendorStatus) && 
        vendorOrder.expectedDeliveryDate && now > vendorOrder.expectedDeliveryDate) {
      slaStatus = 'breached';
    }
    
    // Check if approaching deadline (1 hour before)
    const oneHourBefore = 60 * 60 * 1000;
    if (vendorOrder.vendorStatus === 'pending' && 
        now > new Date(vendorOrder.acknowledgmentDeadline.getTime() - oneHourBefore)) {
      slaStatus = 'at_risk';
    }
    
    if (slaStatus !== vendorOrder.slaStatus) {
      vendorOrder.slaStatus = slaStatus;
      await vendorOrder.save();
    }
    
    return { vendorOrderId, slaStatus };
  } catch (error) {
    throw new Error(`Failed to check SLA: ${error.message}`);
  }
};

/**
 * Escalate delayed order
 */
exports.escalateOrder = async (vendorOrderId) => {
  try {
    const vendorOrder = await VendorOrder.findById(vendorOrderId)
      .populate('vendorId', 'companyName contactPerson');
    
    if (!vendorOrder) {
      throw new Error('Vendor order not found');
    }
    
    vendorOrder.isEscalated = true;
    await vendorOrder.save();
    
    // Send escalation notification
    await sendNotification({
      type: 'vendor_sla_breach',
      title: 'SLA Breach - Order Escalated',
      message: `Order ${vendorOrder.vendorOrderNumber} has breached SLA and requires attention`,
      data: {
        vendorOrderId: vendorOrder._id,
        vendorName: vendorOrder.vendorId.companyName,
        status: vendorOrder.vendorStatus
      },
      priority: 'urgent'
    });
    
    return vendorOrder;
  } catch (error) {
    throw new Error(`Failed to escalate order: ${error.message}`);
  }
};

/**
 * Get vendor orders with filters
 */
exports.getVendorOrders = async (vendorId, filters = {}) => {
  try {
    const query = { vendorId };
    
    if (filters.status) {
      query.vendorStatus = filters.status;
    }
    
    if (filters.slaStatus) {
      query.slaStatus = filters.slaStatus;
    }
    
    if (filters.search) {
      query.$or = [
        { vendorOrderNumber: { $regex: filters.search, $options: 'i' } }
      ];
    }
    
    const vendorOrders = await VendorOrder.find(query)
      .populate({
        path: 'orderId',
        select: 'orderNumber status customerId branchId placedBy createdAt',
        populate: [
          { path: 'customerId', select: 'companyName' },
          { path: 'placedBy', select: 'firstName lastName' },
          { path: 'branchId', select: 'branchName' }
        ]
      })
      .sort({ assignedAt: -1 })
      .limit(filters.limit || 50);
    
    return vendorOrders;
  } catch (error) {
    throw new Error(`Failed to get vendor orders: ${error.message}`);
  }
};
