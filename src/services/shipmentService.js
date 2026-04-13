const Shipment = require('../models/Shipment');
const VendorOrder = require('../models/VendorOrder');
const { sendNotification } = require('./notificationService');

/**
 * Create shipment from vendor order
 */
exports.createShipment = async (vendorOrderId, shipmentData) => {
  try {
    const vendorOrder = await VendorOrder.findById(vendorOrderId)
      .populate('orderId')
      .populate('vendorId');

    if (!vendorOrder) {
      throw new Error('Vendor order not found');
    }

    const shipment = new Shipment({
      vendorOrderId: vendorOrderId,
      orderId: vendorOrder.orderId._id,
      vendorId: vendorOrder.vendorId._id,
      dispatchDate: new Date(),
      expectedDeliveryDate: shipmentData.expectedDeliveryDate,
      trackingNumber: shipmentData.trackingNumber,
      courierPartner: shipmentData.courierPartner,
      courierName: shipmentData.courierName,
      vehicleDetails: shipmentData.vehicleDetails,
      packageDetails: shipmentData.packageDetails,
      specialInstructions: shipmentData.specialInstructions,
      deliveryAddress: vendorOrder.deliveryAddress,
      ewayBillNumber: shipmentData.ewayBillNumber,
      requiresSignature: shipmentData.requiresSignature !== false,
      isFragile: shipmentData.isFragile || false,
      requiresRefrigeration: shipmentData.requiresRefrigeration || false
    });

    await shipment.save();

    // Update vendor order status
    vendorOrder.vendorStatus = 'dispatched';
    await vendorOrder.save();

    // Send notification
    await sendNotification({
      type: 'shipment_created',
      message: `Shipment ${shipment.shipmentNumber} created with tracking number ${shipmentData.trackingNumber}`,
      data: {
        shipmentId: shipment._id,
        shipmentNumber: shipment.shipmentNumber,
        trackingNumber: shipmentData.trackingNumber
      }
    });

    return shipment;
  } catch (error) {
    throw new Error(`Failed to create shipment: ${error.message}`);
  }
};

/**
 * Update shipment status with tracking information
 */
exports.updateShipmentStatus = async (shipmentId, status, location, notes) => {
  try {
    const shipment = await Shipment.findById(shipmentId);

    if (!shipment) {
      throw new Error('Shipment not found');
    }

    // Add to tracking history
    shipment.trackingHistory.push({
      status: status,
      location: location,
      timestamp: new Date(),
      notes: notes
    });

    // Update current status and location
    shipment.status = status;
    if (location) {
      shipment.currentLocation = {
        ...location,
        lastUpdated: new Date()
      };
    }

    // Check if delayed
    if (status !== 'delivered' && new Date() > shipment.expectedDeliveryDate) {
      shipment.isDelayed = true;
    }

    await shipment.save();

    // Send notification
    await sendNotification({
      type: 'shipment_status_updated',
      message: `Shipment ${shipment.shipmentNumber} status updated to ${status}`,
      data: {
        shipmentId: shipment._id,
        status: status,
        location: location
      }
    });

    return shipment;
  } catch (error) {
    throw new Error(`Failed to update shipment status: ${error.message}`);
  }
};

/**
 * Add tracking update
 */
exports.addTrackingUpdate = async (shipmentId, location, notes) => {
  try {
    const shipment = await Shipment.findById(shipmentId);

    if (!shipment) {
      throw new Error('Shipment not found');
    }

    shipment.trackingHistory.push({
      status: shipment.status,
      location: location,
      timestamp: new Date(),
      notes: notes
    });

    shipment.currentLocation = {
      ...location,
      lastUpdated: new Date()
    };

    await shipment.save();

    return shipment;
  } catch (error) {
    throw new Error(`Failed to add tracking update: ${error.message}`);
  }
};

/**
 * Mark shipment as delivered with POD
 */
exports.markDelivered = async (shipmentId, podData) => {
  try {
    const shipment = await Shipment.findById(shipmentId)
      .populate('vendorOrderId');

    if (!shipment) {
      throw new Error('Shipment not found');
    }

    const now = new Date();

    shipment.status = 'delivered';
    shipment.actualDeliveryDate = now;
    shipment.proofOfDelivery = {
      receiverName: podData.receiverName,
      receiverSignature: podData.receiverSignature,
      receiverId: podData.receiverId,
      deliveryPhoto: podData.deliveryPhoto,
      gpsLocation: podData.gpsLocation,
      deliveryOTP: podData.deliveryOTP,
      deliveryTime: now,
      notes: podData.notes
    };

    // Add final tracking update
    shipment.trackingHistory.push({
      status: 'delivered',
      location: podData.gpsLocation,
      timestamp: now,
      notes: 'Delivered'
    });

    shipment.currentLocation = {
      latitude: podData.gpsLocation?.latitude,
      longitude: podData.gpsLocation?.longitude,
      lastUpdated: now
    };

    await shipment.save();

    // Update vendor order status
    const vendorOrder = shipment.vendorOrderId;
    if (vendorOrder) {
      vendorOrder.vendorStatus = 'delivered';
      vendorOrder.actualDeliveryDate = now;
      await vendorOrder.save();
    }

    // Send notification
    await sendNotification({
      type: 'shipment_delivered',
      message: `Shipment ${shipment.shipmentNumber} has been delivered`,
      data: {
        shipmentId: shipment._id,
        shipmentNumber: shipment.shipmentNumber,
        receiverName: podData.receiverName
      }
    });

    return shipment;
  } catch (error) {
    throw new Error(`Failed to mark shipment as delivered: ${error.message}`);
  }
};

/**
 * Mark delivery as failed
 */
exports.markDeliveryFailed = async (shipmentId, reason, notes) => {
  try {
    const shipment = await Shipment.findById(shipmentId);

    if (!shipment) {
      throw new Error('Shipment not found');
    }

    shipment.status = 'failed';
    shipment.delayReason = reason;
    shipment.deliveryNotes = notes;

    shipment.trackingHistory.push({
      status: 'failed',
      timestamp: new Date(),
      notes: `Delivery failed: ${reason}`
    });

    await shipment.save();

    // Send notification
    await sendNotification({
      type: 'shipment_delivery_failed',
      message: `Delivery failed for shipment ${shipment.shipmentNumber}: ${reason}`,
      data: {
        shipmentId: shipment._id,
        reason: reason
      },
      priority: 'high'
    });

    return shipment;
  } catch (error) {
    throw new Error(`Failed to mark delivery as failed: ${error.message}`);
  }
};

/**
 * Get shipment details
 */
exports.getShipment = async (shipmentId) => {
  try {
    const shipment = await Shipment.findById(shipmentId)
      .populate('vendorOrderId')
      .populate('orderId')
      .populate('vendorId', 'companyName contactPerson');

    if (!shipment) {
      throw new Error('Shipment not found');
    }

    return shipment;
  } catch (error) {
    throw new Error(`Failed to get shipment: ${error.message}`);
  }
};

/**
 * Get shipments for vendor
 */
exports.getVendorShipments = async (vendorId, filters = {}) => {
  try {
    const query = { vendorId };

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.search) {
      query.$or = [
        { shipmentNumber: { $regex: filters.search, $options: 'i' } },
        { trackingNumber: { $regex: filters.search, $options: 'i' } }
      ];
    }

    const shipments = await Shipment.find(query)
      .populate('vendorOrderId', 'vendorOrderNumber')
      .sort({ dispatchDate: -1 })
      .limit(filters.limit || 50);

    return shipments;
  } catch (error) {
    throw new Error(`Failed to get vendor shipments: ${error.message}`);
  }
};

/**
 * Get shipment by tracking number (public)
 */
exports.getShipmentByTracking = async (trackingNumber) => {
  try {
    const shipment = await Shipment.findOne({ trackingNumber })
      .select('shipmentNumber trackingNumber status currentLocation trackingHistory expectedDeliveryDate actualDeliveryDate');

    if (!shipment) {
      throw new Error('Shipment not found');
    }

    return shipment;
  } catch (error) {
    throw new Error(`Failed to get shipment: ${error.message}`);
  }
};

/**
 * Get shipment statistics
 */
exports.getShipmentStats = async (vendorId) => {
  try {
    const stats = await Shipment.aggregate([
      { $match: { vendorId: mongoose.Types.ObjectId(vendorId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          avgDeliveryTime: {
            $avg: {
              $subtract: ['$actualDeliveryDate', '$dispatchDate']
            }
          }
        }
      }
    ]);

    const delayedCount = await Shipment.countDocuments({
      vendorId,
      isDelayed: true,
      status: { $ne: 'delivered' }
    });

    return {
      statusStats: stats,
      delayedShipments: delayedCount
    };
  } catch (error) {
    throw new Error(`Failed to get shipment stats: ${error.message}`);
  }
};
