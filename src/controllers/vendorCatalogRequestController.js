const VendorCatalogRequest = require('../models/VendorCatalogRequest');
const Vendor = require('../models/Vendor');
const User = require('../models/User');
const { uploadToAzure } = require('../services/fileUpload');
const { sendNotification } = require('../services/notificationService');

// Vendor uploads a catalog file
const uploadCatalogFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const uploaded = await uploadToAzure(req.file, 'vendor-catalog');
    const vendorId = req.user.vendorId || req.user._id;

    const request = await VendorCatalogRequest.create({
      vendorId,
      uploadedBy: req.user._id,
      fileName: uploaded.fileName,
      filePath: uploaded.filePath,
      fileUrl: uploaded.url,
      fileSize: uploaded.size,
      status: 'pending',
    });

    await request.populate('vendorId', 'companyName vendorCode ownerType ownerClientId');

    // Route notification: BYV vendor → Central Admin, TradeNXT vendor → Super Admin
    const vendor = request.vendorId;
    if (vendor?.ownerType === 'client' && vendor?.ownerClientId) {
      // Find the Central Admin user for this client company
      const centralAdmin = await User.findOne({
        customerId: vendor.ownerClientId,
        userType: 'central_admin',
        isActive: true,
      }).select('_id');

      await sendNotification({
        recipientRole: 'central_admin',
        recipientUserId: centralAdmin?._id || null,
        type: 'catalog_upload_pending',
        message: `${vendor.companyName} has uploaded a new catalog for your review.`,
        data: { vendorCatalogRequestId: request._id },
      });
    } else {
      await sendNotification({
        recipientRole: 'super_admin',
        type: 'catalog_upload_pending',
        message: `${vendor?.companyName || 'A vendor'} has uploaded a new catalog for review.`,
        data: { vendorCatalogRequestId: request._id },
      });
    }

    res.status(201).json({ message: 'File uploaded successfully', data: request });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Vendor gets their own uploads
const getMyUploads = async (req, res) => {
  try {
    const vendorId = req.user.vendorId || req.user._id;
    const uploads = await VendorCatalogRequest.find({ vendorId })
      .sort({ createdAt: -1 })
      .populate('vendorId', 'companyName vendorCode');

    res.json({ data: uploads });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Admin gets all uploads with search/filter
const getAllUploads = async (req, res) => {
  try {
    const { search, vendorId, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (vendorId) filter.vendorId = vendorId;

    let query = VendorCatalogRequest.find(filter)
      .populate('vendorId', 'companyName vendorCode')
      .populate('uploadedBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    const all = await query;

    // Client-side search on fileName and vendor name
    let results = all;
    if (search) {
      const s = search.toLowerCase();
      results = all.filter(r =>
        r.fileName.toLowerCase().includes(s) ||
        r.vendorId?.companyName?.toLowerCase().includes(s)
      );
    }

    const total = results.length;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const paginated = results.slice(skip, skip + parseInt(limit));

    res.json({ data: paginated, total, pages: Math.ceil(total / parseInt(limit)) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Download a file
const downloadFile = async (req, res) => {
  try {
    const request = await VendorCatalogRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ error: 'File not found' });

    res.json({ data: { url: request.fileUrl, fileName: request.fileName } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { uploadCatalogFile, getMyUploads, getAllUploads, downloadFile };
