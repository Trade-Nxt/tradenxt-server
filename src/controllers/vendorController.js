const Vendor = require('../models/Vendor');
const User = require('../models/User');
const { uploadToAzure } = require('../services/fileUpload');

// Create new vendor
exports.createVendor = async (req, res) => {
  try {
    const vendor = new Vendor(req.body);
    await vendor.save();
    
    res.status(201).json({
      success: true,
      message: 'Vendor created successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

// Get all vendors with filters
exports.getVendors = async (req, res) => {
  try {
    const { status, category, city, state, search, page = 1, limit = 20 } = req.query;
    
    const filter = {};
    
    if (status) filter.status = status;
    if (category) filter.categories = category;
    if (city) filter.serviceableCities = city;
    if (state) filter.serviceableStates = state;
    
    if (search) {
      filter.$or = [
        { companyName: { $regex: search, $options: 'i' } },
        { vendorCode: { $regex: search, $options: 'i' } },
        { 'contactPerson.name': { $regex: search, $options: 'i' } }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const vendors = await Vendor.find(filter)
      .populate('categories', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Vendor.countDocuments(filter);
    
    res.json({
      success: true,
      data: vendors,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching vendors:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Get single vendor by ID
exports.getVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id)
      .populate('categories', 'name')
      .populate('verifiedBy', 'firstName lastName email');
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      data: vendor
    });
  } catch (error) {
    console.error('Error fetching vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Update vendor
exports.updateVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Vendor updated successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error updating vendor:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

// Delete vendor
exports.deleteVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findByIdAndDelete(req.params.id);
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Vendor deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Verify vendor (approve/reject)
exports.verifyVendor = async (req, res) => {
  try {
    const { status, notes } = req.body;
    
    if (!['approved', 'rejected', 'active'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status. Must be approved, rejected, or active'
      });
    }
    
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      {
        status,
        verificationNotes: notes,
        verifiedBy: req.user._id,
        verifiedAt: new Date()
      },
      { new: true }
    );
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      message: `Vendor ${status} successfully`,
      data: vendor
    });
  } catch (error) {
    console.error('Error verifying vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Block vendor
exports.blockVendor = async (req, res) => {
  try {
    const { reason } = req.body;
    
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      {
        status: 'blocked',
        verificationNotes: reason,
        isActive: false
      },
      { new: true }
    );
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Vendor blocked successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error blocking vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Upload vendor document
exports.uploadVendorDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded'
      });
    }
    
    const { type } = req.body;
    
    if (!['gst_certificate', 'pan_card', 'cancelled_cheque', 'agreement', 'other'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid document type'
      });
    }
    
    const fileUrl = await uploadToAzure(req.file, 'vendor-documents');
    
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    vendor.documents.push({
      type,
      fileName: req.file.originalname,
      filePath: fileUrl
    });
    
    await vendor.save();
    
    res.json({
      success: true,
      message: 'Document uploaded successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error uploading document:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Get vendor statistics
exports.getVendorStats = async (req, res) => {
  try {
    const stats = await Vendor.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);
    
    const totalVendors = await Vendor.countDocuments();
    const activeVendors = await Vendor.countDocuments({ isActive: true });
    
    res.json({
      success: true,
      data: {
        total: totalVendors,
        active: activeVendors,
        byStatus: stats
      }
    });
  } catch (error) {
    console.error('Error fetching vendor stats:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
