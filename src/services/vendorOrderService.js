const VendorOrder = require('../models/VendorOrder');
const Order = require('../models/Order');
const Vendor = require('../models/Vendor');
const Customer = require('../models/Customer');
const User = require('../models/User');
const Invoice = require('../models/Invoice');
const { sendNotification } = require('./notificationService');
const tatService = require('./tatService');
const { sendEmail } = require('./emailService');
const { resolveOrderNotificationRecipients } = require('./orderNotificationService');
const { buildApprovalEmailHtml, buildRejectionEmailHtml, buildVendorAssignedEmailHtml, buildDeliveredClientEmailHtml, buildDeliveredVendorEmailHtml } = require('../utils/orderEmailTemplates');
const { logger } = require('../middleware/errorHandler');
const { recalculateVendorScore } = require('./vendorScoringService');
const { generateInvoiceForOrder } = require('./autoInvoiceService');
const { createPaymentRecordsOnDelivery } = require('./paymentService');
const { generateChallanForOrder } = require('./deliveryChallanService');

/**
 * Create VendorOrder(s) from order.vendors[] assignments.
 * Handles both single-vendor and split-order scenarios.
 * Each vendor only sees the items assigned to them.
 * Returns array of created VendorOrders.
 */
exports.createFromApprovedOrder = async (order) => {
  try {
    if (!order.vendors || order.vendors.length === 0) return [];

    // Never create VendorOrders for a parent order that has been split
    if (order.childOrderIds && order.childOrderIds.length > 0) return [];

    const created = [];

    for (const assignment of order.vendors) {
      // Skip if a VendorOrder already exists for this vendor+order pair
      const existing = await VendorOrder.findOne({ orderId: order._id, vendorId: assignment.vendorId });
      if (existing) { created.push(existing); continue; }

      const vendor = await Vendor.findById(assignment.vendorId);
      if (!vendor) continue;

      // Only include items explicitly assigned to this vendor
      const assignedItemIds = (assignment.assignedItems || []).map(id => id.toString());
      let assignedOrderItems;
      if (assignedItemIds.length > 0) {
        assignedOrderItems = order.items.filter(item => assignedItemIds.includes(item._id.toString()));
        // Fallback: if IDs don't match (e.g. child order with new item IDs), use all items
        if (assignedOrderItems.length === 0) {
          assignedOrderItems = order.items;
        }
      } else {
        assignedOrderItems = order.items; // single vendor gets all items
      }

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

      // Resolve branch name and contact info
      let branchName = 'Headquarters';
      let contactPerson = '';
      let contactPhone = '';
      if (order.branchId) {
        const branch = await Customer.findById(order.branchId).select('branchName companyName contactPerson');
        if (branch) {
          branchName = branch.branchName || branch.companyName || 'Branch';
          contactPerson = branch.contactPerson?.name || '';
          contactPhone = branch.contactPerson?.phone || '';
        }
      } else if (order.customerId) {
        const customer = await Customer.findById(order.customerId).select('companyName contactPerson');
        if (customer) {
          branchName = customer.companyName || 'Headquarters';
          contactPerson = customer.contactPerson?.name || '';
          contactPhone = customer.contactPerson?.phone || '';
        }
      }
      // Use placedBy info as fallback for contact
      if (!contactPerson && order.placedBy) {
        const placer = await User.findById(order.placedBy).select('firstName lastName phone');
        if (placer) {
          contactPerson = `${placer.firstName || ''} ${placer.lastName || ''}`.trim();
          contactPhone = contactPhone || placer.phone || '';
        }
      }

      // Use shippingAddress, fall back to billingAddress
      const shipAddr = order.shippingAddress?.addressLine1 ? order.shippingAddress : order.billingAddress;

      const vendorOrder = new VendorOrder({
        orderId: order._id,
        vendorId: vendor._id,
        items,
        totalAmount,
        deliveryAddress: {
          branchName,
          addressLine1: shipAddr?.addressLine1 || '',
          addressLine2: shipAddr?.addressLine2 || '',
          city: shipAddr?.city || '',
          state: shipAddr?.state || '',
          pincode: shipAddr?.pincode || '',
          country: shipAddr?.country || 'India',
          contactPerson,
          contactPhone
        },
        vendorStatus: 'pending',
        assignedAt: new Date()
      });

      const originCity = vendor.warehouseAddress?.city;
      const deliveryCity = order.shippingAddress?.city;
      let tatDays = null;
      if (originCity && deliveryCity) {
        tatDays = await tatService.getTATDays(vendor._id, originCity, deliveryCity);
      }
      if (tatDays !== null) {
        vendorOrder.tatDays = tatDays;
        const delivery = new Date();
        delivery.setDate(delivery.getDate() + tatDays);
        vendorOrder.expectedDeliveryDate = delivery;
      } else {
        console.warn(`No TAT configured for route: ${originCity} → ${deliveryCity}`);
      }

      await vendorOrder.save();

      await Vendor.updateOne({ _id: vendor._id }, { $inc: { 'performance.totalOrders': 1 } });

      try {
        if (vendor?.contactPerson?.email) {
          await sendEmail(
            vendor.contactPerson.email,
            `New Order Assigned — ${order.orderNumber}`,
            buildVendorAssignedEmailHtml(order, vendorOrder),
            null, [], [], process.env.SMTP_REPLY_TO
          );
        } else {
          logger.warn('Vendor assignment email skipped — no vendor contact email', {
            orderId: order._id,
            vendorId: vendor?._id,
          });
        }
      } catch (emailErr) {
        logger.error('Vendor assignment email failed (non-fatal)', {
          orderId: order._id,
          vendorId: vendor?._id,
          error: emailErr.message,
        });
      }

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

    const originCity = vendor.warehouseAddress?.city;
    const deliveryCity = order.deliveryAddress?.city;
    let tatDays = null;
    if (originCity && deliveryCity) {
      tatDays = await tatService.getTATDays(vendor._id, originCity, deliveryCity);
    }
    if (tatDays !== null) {
      vendorOrder.tatDays = tatDays;
      const delivery = new Date();
      delivery.setDate(delivery.getDate() + tatDays);
      vendorOrder.expectedDeliveryDate = delivery;
    } else {
      console.warn(`No TAT configured for route: ${originCity} → ${deliveryCity}`);
    }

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
    
    if (!['pending'].includes(vendorOrder.vendorStatus)) {
      throw new Error(`Cannot acknowledge order — current status is '${vendorOrder.vendorStatus}'`);
    }
    
    const now = new Date();
    const acknowledgmentTime = Math.floor((now - vendorOrder.assignedAt) / 60000); // in minutes
    
    vendorOrder.vendorStatus = 'acknowledged';
    vendorOrder.acknowledgedAt = now;
    vendorOrder.performanceMetrics = vendorOrder.performanceMetrics || {};
    vendorOrder.performanceMetrics.acknowledgmentTime = acknowledgmentTime;
    
    // Check SLA
    if (vendorOrder.acknowledgmentDeadline && now > vendorOrder.acknowledgmentDeadline) {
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
    
    // Allow accept from pending (skip acknowledge) or acknowledged
    if (!['pending', 'acknowledged'].includes(vendorOrder.vendorStatus)) {
      throw new Error(`Cannot accept order — current status is '${vendorOrder.vendorStatus}'`);
    }
    
    const now = new Date();
    
    // Auto-acknowledge if still pending
    if (vendorOrder.vendorStatus === 'pending') {
      vendorOrder.acknowledgedAt = now;
      vendorOrder.performanceMetrics = vendorOrder.performanceMetrics || {};
      vendorOrder.performanceMetrics.acknowledgmentTime = Math.floor((now - vendorOrder.assignedAt) / 60000);
    }
    
    const acceptanceTime = Math.floor((now - (vendorOrder.acknowledgedAt || vendorOrder.assignedAt)) / 60000);
    
    vendorOrder.vendorStatus = 'accepted';
    vendorOrder.acceptedAt = now;
    vendorOrder.expectedDeliveryDate = new Date(expectedDate);
    vendorOrder.vendorNotes = notes;
    vendorOrder.performanceMetrics = vendorOrder.performanceMetrics || {};
    vendorOrder.performanceMetrics.acceptanceTime = acceptanceTime;
    
    // Check SLA
    if (vendorOrder.acceptanceDeadline && now > vendorOrder.acceptanceDeadline) {
      vendorOrder.slaStatus = 'breached';
      vendorOrder.slaBreaches.push({
        type: 'acceptance',
        breachedAt: now,
        escalationLevel: 1
      });
    }
    
    await vendorOrder.save();

    // Update main order to 'processing' only when ALL active vendor orders are accepted
    const order = await Order.findById(vendorOrder.orderId);
    if (order) {
      const allVendorOrders = await VendorOrder.find({ orderId: order._id, isActive: true });
      const allAccepted = allVendorOrders.every(vo =>
        ['accepted', 'packing', 'dispatched', 'delivered'].includes(vo.vendorStatus)
      );
      if (allAccepted && order.status !== 'processing') {
        order.status = 'processing';
        order._statusComment = 'All vendors accepted — moved to processing';
        await order.save();
      }
      // Sync parent order status if this is a child order
      await syncParentOrderStatus(order);

      // Email the order placer (and CC central_admin if placed by branch_admin)
      try {
        const { to, cc } = await resolveOrderNotificationRecipients(order);
        if (to) {
          await sendEmail(
            to,
            `Your Order Has Been Accepted — ${order.orderNumber}`,
            buildApprovalEmailHtml(order),
            null,
            cc,
            [],
            process.env.SMTP_REPLY_TO
          );
        } else {
          logger.warn('[vendorOrderService] acceptOrder: could not resolve email recipient', { orderId: order._id });
        }
      } catch (emailErr) {
        logger.error('[vendorOrderService] acceptOrder: email failed (non-fatal)', { error: emailErr.message, orderId: order._id });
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
 * Vendor rejects order with reason — resets the order for vendor re-selection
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
    vendorOrder.isActive = false;
    
    await vendorOrder.save();
    
    // Update vendor performance metrics
    const vendor = await Vendor.findById(vendorId);
    if (vendor) {
      await Vendor.updateOne({ _id: vendorId }, { $inc: { 'performance.cancelledOrders': 1 } });
    }
    
    // Reset the associated order for vendor re-selection
    const order = await Order.findById(vendorOrder.orderId._id || vendorOrder.orderId);
    if (order) {
      // Remove the rejected vendor from order.vendors
      order.vendors = (order.vendors || []).filter(
        v => v.vendorId.toString() !== vendorId.toString()
      );
      // Reset routing status so admin can re-assign
      order.routingStatus = 'pending';
      // Track the rejection
      if (!order.vendorRejections) order.vendorRejections = [];
      order.vendorRejections.push({
        vendorId: vendorId,
        vendorName: vendor?.companyName || 'Unknown',
        reason: reason,
        details: details,
        rejectedAt: new Date()
      });
      // Store rejection info in routing log
      if (!order.routingLog) order.routingLog = [];
      order.routingLog.push({
        timestamp: new Date(),
        action: 'vendor_rejected',
        vendorId: vendorId,
        vendorName: vendor?.companyName || 'Unknown',
        reason: `${reason}${details ? ': ' + details : ''}`
      });
      order.timeline.push({
        status: 'vendor_rejected',
        timestamp: new Date(),
        comments: `Vendor ${vendor?.companyName || 'Unknown'} rejected this order. Reason: ${reason}${details ? ' — ' + details : ''}. Awaiting vendor re-selection.`
      });
      await order.save();

      // Email the order placer (and CC central_admin if placed by branch_admin)
      try {
        const { to, cc } = await resolveOrderNotificationRecipients(order);
        if (to) {
          await sendEmail(
            to,
            `Your Order Has Been Rejected by Vendor — ${order.orderNumber}`,
            buildRejectionEmailHtml(order, `${reason}${details ? ' — ' + details : ''}`),
            null,
            cc,
            [],
            process.env.SMTP_REPLY_TO
          );
        } else {
          logger.warn('[vendorOrderService] rejectOrder: could not resolve email recipient', { orderId: order._id });
        }
      } catch (emailErr) {
        logger.error('[vendorOrderService] rejectOrder: email failed (non-fatal)', { error: emailErr.message, orderId: order._id });
      }
    }
    
    // Notify admin for re-routing with rejection details
    await sendNotification({
      recipientRole: 'super_admin',
      type: 'vendor_order_rejected',
      title: 'Vendor Rejected Order — Re-selection Required',
      message: `Vendor ${vendor?.companyName || 'Unknown'} rejected order ${vendorOrder.vendorOrderNumber}. Reason: ${reason}${details ? ' — ' + details : ''}. Please re-assign a vendor.`,
      data: {
        vendorOrderId: vendorOrder._id,
        reason: reason,
        details: details,
        orderId: vendorOrder.orderId._id || vendorOrder.orderId
      },
      priority: 'high'
    });
    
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

    // Sync status back to main Order only when ALL active vendor orders reach that stage
    const order = await Order.findById(vendorOrder.orderId);
    if (order) {
      const statusMap = { packing: 'processing', dispatched: 'shipped', delivered: 'delivered' };
      const mainStatus = statusMap[status];
      if (mainStatus) {
        const allVendorOrders = await VendorOrder.find({ orderId: order._id, isActive: true });
        const reached = { packing: ['packing','dispatched','delivered'], dispatched: ['dispatched','delivered'], delivered: ['delivered'] };
        const allReached = allVendorOrders.every(vo => reached[status]?.includes(vo.vendorStatus));
        if (allReached && order.status !== mainStatus) {
          order.status = mainStatus;
          order._updatedBy = updatedBy;
          order._statusComment = `Status updated to ${mainStatus} by vendor`;
          await order.save();
        }
      }
      // Sync parent order status if this is a child order
      await syncParentOrderStatus(order);
    }

    // Update delivery date and performance metrics if delivered
    if (status === 'delivered') {
      vendorOrder.actualDeliveryDate = new Date();
      const fulfillmentTime = Math.floor(
        (vendorOrder.actualDeliveryDate - vendorOrder.acceptedAt) / (1000 * 60 * 60 * 24)
      );
      vendorOrder.performanceMetrics.fulfillmentTime = fulfillmentTime;
      const isOnTime = vendorOrder.expectedDeliveryDate
        ? vendorOrder.actualDeliveryDate <= vendorOrder.expectedDeliveryDate
        : true;
      vendorOrder.performanceMetrics.onTimeDelivery = isOnTime;

      // Update slaStatus based on delivery timeliness
      if (!isOnTime) {
        vendorOrder.slaStatus = 'breached';
        vendorOrder.slaBreaches.push({
          type: 'delivery',
          breachedAt: vendorOrder.actualDeliveryDate,
          escalationLevel: 1
        });
      } else if (vendorOrder.slaStatus !== 'breached') {
        vendorOrder.slaStatus = 'on_time';
      }

      await vendorOrder.save();

      // Recalculate vendor score after delivery data is persisted
      await recalculateVendorScore(vendorId);

      // Auto-generate invoice when order reaches delivered
      if (order && order.status === 'delivered') {
        try {
          const existingInvoice = await Invoice.findOne({ orderId: order._id });
          if (!existingInvoice) {
            await generateInvoiceForOrder(order, updatedBy || vendorId);
          }
        } catch (invoiceErr) {
          console.error('Auto invoice generation failed (non-fatal):', invoiceErr.message);
        }

        // Auto-create payment records
        try {
          await createPaymentRecordsOnDelivery(order);
        } catch (payErr) {
          console.error('Payment record creation failed (non-fatal):', payErr.message);
        }

        // Email client (and CC central_admin if branch_admin placed the order)
        try {
          const { to, cc } = await resolveOrderNotificationRecipients(order);
          if (to) {
            await sendEmail(
              to,
              `Your Order Has Been Delivered — ${order.orderNumber}`,
              buildDeliveredClientEmailHtml(order, vendorOrder),
              null,
              cc,
              [],
              process.env.SMTP_REPLY_TO
            );
          } else {
            logger.warn('Delivered client email skipped — no valid recipient resolved', {
              orderId: order._id,
              vendorOrderId: vendorOrder._id,
            });
          }
        } catch (emailErr) {
          logger.error('Delivered client email failed (non-fatal)', {
            orderId: order._id,
            error: emailErr.message,
          });
        }

        // Email vendor — delivery confirmation
        try {
          const vendorDoc = await Vendor.findById(vendorOrder.vendorId).select('contactPerson.email');
          if (vendorDoc?.contactPerson?.email) {
            await sendEmail(
              vendorDoc.contactPerson.email,
              `Delivery Confirmed — ${order.orderNumber}`,
              buildDeliveredVendorEmailHtml(order, vendorOrder),
              null, [], [], process.env.SMTP_REPLY_TO
            );
          } else {
            logger.warn('Delivered vendor email skipped — no vendor contact email', {
              orderId: order._id,
              vendorOrderId: vendorOrder._id,
            });
          }
        } catch (emailErr) {
          logger.error('Delivered vendor email failed (non-fatal)', {
            orderId: order._id,
            error: emailErr.message,
          });
        }
      }
    }

    // Generate DC when order reaches dispatched (main order becomes 'shipped')
    if (status === 'dispatched' && order) {
      try {
        await generateChallanForOrder(order, updatedBy || vendorId);
      } catch (dcErr) {
        logger.error('DC generation failed (non-fatal)', { orderId: order._id, error: dcErr.message });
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
 * Sync parent order status when all child orders reach a common stage
 */
async function syncParentOrderStatus(childOrder) {
  if (!childOrder.parentOrderId) return;
  try {
    const parentOrder = await Order.findById(childOrder.parentOrderId);
    if (!parentOrder || !parentOrder.childOrderIds || parentOrder.childOrderIds.length === 0) return;

    const childOrders = await Order.find({ _id: { $in: parentOrder.childOrderIds } });
    if (childOrders.length === 0) return;

    // Define status progression order
    const statusRank = { approved: 1, processing: 2, shipped: 3, delivered: 4 };

    // Find the minimum stage all children have reached
    const childStatuses = childOrders.map(c => statusRank[c.status]).filter(r => r != null);
    if (childStatuses.length === 0) return;

    const minRank = Math.min(...childStatuses);
    const rankToStatus = { 1: 'approved', 2: 'processing', 3: 'shipped', 4: 'delivered' };
    const targetStatus = rankToStatus[minRank];

    const parentRank = statusRank[parentOrder.status] || 0;
    if (targetStatus && minRank > parentRank) {
      parentOrder.status = targetStatus;
      parentOrder._statusComment = `All split orders reached ${targetStatus}`;
      await parentOrder.save();
    }
  } catch (err) {
    console.error('syncParentOrderStatus error:', err.message);
  }
}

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
