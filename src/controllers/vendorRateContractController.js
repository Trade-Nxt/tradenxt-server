const VendorRateContract = require('../models/VendorRateContract');
const { uploadToS3, deleteFile } = require('../services/s3Storage');

exports.upload = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file provided' });
    const uploaded = await uploadToS3(req.file, 'rate-contracts');
    const contract = await VendorRateContract.create({
      fileName: req.file.originalname,
      filePath: uploaded.filePath,
      url: uploaded.url,
      size: uploaded.size,
      ...(req.user?._id !== 'admin' && { uploadedBy: req.user?._id }),
    });
    res.status(201).json({ success: true, data: contract });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getAll = async (req, res) => {
  try {
    const contracts = await VendorRateContract.find()
      .populate('uploadedBy', 'firstName lastName')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: contracts });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const contract = await VendorRateContract.findById(req.params.id);
    if (!contract) return res.status(404).json({ success: false, error: 'Not found' });
    await deleteFile(contract.filePath);
    await VendorRateContract.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
