const shipmentService = require('../services/shipmentService');
const Shipment = require('../models/Shipment');
const { uploadToAzure } = require('../services/fileUpload');

/**
 * Create shipment
 */
exports.createShipment = async (req, res) => {
  try {
    const { vendorOrderId, ...shipmentData } = req.body;

    if (!vendorOrderId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor order ID is required'
      });
    }

    const shipment = await shipmentService.createShipment(vendorOrderId, shipmentData);

    res.status(201).json({
      success: true,
      message: 'Shipment created successfully',
      data: shipment
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get shipment details
 */
exports.getShipment = async (req, res) => {
  try {
    const shipment = await shipmentService.getShipment(req.params.id);

    res.json({
      success: true,
      data: shipment
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get vendor shipments
 */
exports.getVendorShipments = async (req, res) => {
  try {
    const vendorId = req.user.vendorId || req.query.vendorId;

    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID is required'
      });
    }

    const filters = {
      status: req.query.status,
      search: req.query.search,
      limit: parseInt(req.query.limit) || 50
    };

    const shipments = await shipmentService.getVendorShipments(vendorId, filters);

    res.json({
      success: true,
      data: shipments,
      count: shipments.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Update shipment status
 */
exports.updateShipmentStatus = async (req, res) => {
  try {
    const { status, location, notes } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'Status is required'
      });
    }

    const shipment = await shipmentService.updateShipmentStatus(
      req.params.id,
      status,
      location,
      notes
    );

    res.json({
      success: true,
      message: 'Shipment status updated successfully',
      data: shipment
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Add tracking update
 */
exports.addTrackingUpdate = async (req, res) => {
  try {
    const { location, notes } = req.body;

    const shipment = await shipmentService.addTrackingUpdate(
      req.params.id,
      location,
      notes
    );

    res.json({
      success: true,
      message: 'Tracking update added successfully',
      data: shipment
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Mark as delivered with POD
 */
exports.markDelivered = async (req, res) => {
  try {
    const podData = req.body;

    // Handle file uploads if present
    if (req.files) {
      if (req.files.receiverSignature) {
        const signatureUrl = await uploadToAzure(req.files.receiverSignature[0], 'pod-signatures');
        podData.receiverSignature = typeof signatureUrl === 'string' ? signatureUrl : signatureUrl.url;
      }

      if (req.files.deliveryPhoto) {
        const photoUrl = await uploadToAzure(req.files.deliveryPhoto[0], 'pod-photos');
        podData.deliveryPhoto = typeof photoUrl === 'string' ? photoUrl : photoUrl.url;
      }
    }

    const shipment = await shipmentService.markDelivered(req.params.id, podData);

    res.json({
      success: true,
      message: 'Shipment marked as delivered',
      data: shipment
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Mark delivery failed
 */
exports.markDeliveryFailed = async (req, res) => {
  try {
    const { reason, notes } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Failure reason is required'
      });
    }

    const shipment = await shipmentService.markDeliveryFailed(
      req.params.id,
      reason,
      notes
    );

    res.json({
      success: true,
      message: 'Delivery marked as failed',
      data: shipment
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get shipment by tracking number (public)
 */
exports.getShipmentByTracking = async (req, res) => {
  try {
    const { trackingNumber } = req.params;

    const shipment = await shipmentService.getShipmentByTracking(trackingNumber);

    res.json({
      success: true,
      data: shipment
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get shipment statistics
 */
exports.getShipmentStats = async (req, res) => {
  try {
    const vendorId = req.user.vendorId || req.query.vendorId;

    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID is required'
      });
    }

    const stats = await shipmentService.getShipmentStats(vendorId);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
