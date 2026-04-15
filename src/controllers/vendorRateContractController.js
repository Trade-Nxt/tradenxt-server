const VendorRateContract = require('../models/VendorRateContract');
const Vendor = require('../models/Vendor');

// Create contract
exports.create = async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.body.vendorId);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    const contract = new VendorRateContract({
      ...req.body,
      ...(req.user._id !== 'admin' && { createdBy: req.user._id }),
      status: req.body.status || 'draft'
    });
    await contract.save();

    const populated = await VendorRateContract.findById(contract._id)
      .populate('vendorId', 'companyName vendorCode')
      .populate('items.productId', 'name sku')
      .populate('createdBy', 'firstName lastName');

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Get all contracts with filters
exports.getAll = async (req, res) => {
  try {
    const { vendorId, status, expiringSoon, search, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (vendorId) filter.vendorId = vendorId;
    if (status) filter.status = status;

    if (expiringSoon === 'true') {
      const now = new Date();
      const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      filter.status = 'active';
      filter.validTo = { $gte: now, $lte: thirtyDays };
    }

    if (search) {
      filter.$or = [
        { contractNumber: { $regex: search, $options: 'i' } },
        { title: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const contracts = await VendorRateContract.find(filter)
      .populate('vendorId', 'companyName vendorCode')
      .populate('items.productId', 'name sku')
      .populate('createdBy', 'firstName lastName')
      .populate('approvedBy', 'firstName lastName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await VendorRateContract.countDocuments(filter);

    res.json({
      success: true,
      data: contracts,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get single contract
exports.getById = async (req, res) => {
  try {
    const contract = await VendorRateContract.findById(req.params.id)
      .populate('vendorId', 'companyName vendorCode contactPerson')
      .populate('items.productId', 'name sku categoryId pricing')
      .populate('createdBy', 'firstName lastName')
      .populate('approvedBy', 'firstName lastName')
      .populate('parentContractId', 'contractNumber version');

    if (!contract) return res.status(404).json({ success: false, error: 'Contract not found' });

    // Get version history
    let versionHistory = [];
    if (contract.parentContractId) {
      versionHistory = await VendorRateContract.find({
        $or: [
          { _id: contract.parentContractId._id },
          { parentContractId: contract.parentContractId._id }
        ]
      }).select('contractNumber version status createdAt').sort({ version: 1 });
    }

    res.json({ success: true, data: contract, versionHistory });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Update contract (only draft/pending)
exports.update = async (req, res) => {
  try {
    const contract = await VendorRateContract.findById(req.params.id);
    if (!contract) return res.status(404).json({ success: false, error: 'Contract not found' });

    if (!['draft', 'pending_approval'].includes(contract.status)) {
      return res.status(400).json({ success: false, error: 'Only draft or pending contracts can be edited' });
    }

    const { vendorId, contractNumber, createdBy, version, parentContractId, ...updateData } = req.body;

    Object.assign(contract, updateData);
    await contract.save();

    const populated = await VendorRateContract.findById(contract._id)
      .populate('vendorId', 'companyName vendorCode')
      .populate('items.productId', 'name sku');

    res.json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Approve contract
exports.approve = async (req, res) => {
  try {
    const contract = await VendorRateContract.findById(req.params.id);
    if (!contract) return res.status(404).json({ success: false, error: 'Contract not found' });

    if (contract.status !== 'pending_approval' && contract.status !== 'draft') {
      return res.status(400).json({ success: false, error: `Cannot approve contract with status: ${contract.status}` });
    }

    contract.status = 'active';
    if (req.user._id !== 'admin') contract.approvedBy = req.user._id;
    contract.approvedAt = new Date();
    await contract.save();

    res.json({ success: true, message: 'Contract approved and activated', data: contract });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Terminate contract
exports.terminate = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ success: false, error: 'Termination reason is required' });

    const contract = await VendorRateContract.findById(req.params.id);
    if (!contract) return res.status(404).json({ success: false, error: 'Contract not found' });

    if (contract.status !== 'active') {
      return res.status(400).json({ success: false, error: 'Only active contracts can be terminated' });
    }

    contract.status = 'terminated';
    if (req.user._id !== 'admin') contract.terminatedBy = req.user._id;
    contract.terminatedAt = new Date();
    contract.terminationReason = reason;
    await contract.save();

    res.json({ success: true, message: 'Contract terminated', data: contract });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Revise contract (creates new version, supersedes old)
exports.revise = async (req, res) => {
  try {
    const oldContract = await VendorRateContract.findById(req.params.id);
    if (!oldContract) return res.status(404).json({ success: false, error: 'Contract not found' });

    if (oldContract.status !== 'active') {
      return res.status(400).json({ success: false, error: 'Only active contracts can be revised' });
    }

    // Supersede old contract
    oldContract.status = 'superseded';
    await oldContract.save();

    // Create new version
    const rootParent = oldContract.parentContractId || oldContract._id;

    const newContract = new VendorRateContract({
      vendorId: oldContract.vendorId,
      title: req.body.title || oldContract.title,
      description: req.body.description || oldContract.description,
      items: req.body.items || oldContract.items,
      validFrom: req.body.validFrom || new Date(),
      validTo: req.body.validTo || oldContract.validTo,
      paymentTerms: req.body.paymentTerms || oldContract.paymentTerms,
      deliveryTerms: req.body.deliveryTerms || oldContract.deliveryTerms,
      defaultLeadTimeDays: req.body.defaultLeadTimeDays || oldContract.defaultLeadTimeDays,
      version: oldContract.version + 1,
      parentContractId: rootParent,
      revisionNotes: req.body.revisionNotes || '',
      status: 'active',
      ...(req.user._id !== 'admin' && { createdBy: req.user._id }),
      ...(req.user._id !== 'admin' && { approvedBy: req.user._id }),
      approvedAt: new Date(),
      notes: req.body.notes || oldContract.notes
    });

    await newContract.save();

    const populated = await VendorRateContract.findById(newContract._id)
      .populate('vendorId', 'companyName vendorCode')
      .populate('items.productId', 'name sku');

    res.status(201).json({
      success: true,
      message: `Contract revised to v${newContract.version}`,
      data: populated,
      supersededContractId: oldContract._id
    });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Price lookup: contract price for vendor + product + city
exports.priceLookup = async (req, res) => {
  try {
    const { vendorId, productId, city } = req.query;
    if (!vendorId || !productId) {
      return res.status(400).json({ success: false, error: 'vendorId and productId are required' });
    }

    const contract = await VendorRateContract.getActiveContract(vendorId, productId);
    if (!contract) {
      return res.status(404).json({ success: false, error: 'No active contract found for this vendor + product' });
    }

    const priceInfo = contract.getLockedPrice(productId, city);
    if (!priceInfo) {
      return res.status(404).json({ success: false, error: 'Product not found in contract' });
    }

    const gstAmount = priceInfo.price * (priceInfo.gstRate / 100);

    res.json({
      success: true,
      data: {
        contractNumber: contract.contractNumber,
        contractId: contract._id,
        version: contract.version,
        vendorId,
        productId,
        lockedPrice: priceInfo.price,
        gstRate: priceInfo.gstRate,
        gstAmount,
        totalPrice: priceInfo.price + gstAmount,
        unit: priceInfo.unit,
        hsnCode: priceInfo.hsnCode,
        moq: priceInfo.moq,
        validFrom: contract.validFrom,
        validTo: contract.validTo,
        appliedCity: city || null
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Delete contract (only draft)
exports.remove = async (req, res) => {
  try {
    const contract = await VendorRateContract.findById(req.params.id);
    if (!contract) return res.status(404).json({ success: false, error: 'Contract not found' });

    if (contract.status !== 'draft') {
      return res.status(400).json({ success: false, error: 'Only draft contracts can be deleted' });
    }

    await VendorRateContract.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Contract deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Stats
exports.getStats = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [total, active, draft, expired, expiringSoon, vendorCount] = await Promise.all([
      VendorRateContract.countDocuments(),
      VendorRateContract.countDocuments({ status: 'active', validFrom: { $lte: now }, validTo: { $gte: now } }),
      VendorRateContract.countDocuments({ status: 'draft' }),
      VendorRateContract.countDocuments({ $or: [{ status: 'expired' }, { status: 'active', validTo: { $lt: now } }] }),
      VendorRateContract.countDocuments({ status: 'active', validTo: { $gte: now, $lte: thirtyDays } }),
      VendorRateContract.distinct('vendorId', { status: 'active' }).then(ids => ids.length)
    ]);

    res.json({
      success: true,
      data: { total, active, draft, expired, expiringSoon, vendorsWithContracts: vendorCount }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Check and mark expired contracts (called by cron or manually)
exports.checkExpiry = async (req, res) => {
  try {
    const now = new Date();

    // Mark expired
    const expiredResult = await VendorRateContract.updateMany(
      { status: 'active', validTo: { $lt: now } },
      { $set: { status: 'expired' } }
    );

    res.json({
      success: true,
      data: { expiredCount: expiredResult.modifiedCount }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
