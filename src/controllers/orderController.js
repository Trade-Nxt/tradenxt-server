const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const PricingEngine = require('../services/pricingEngine');
const BudgetService = require('../services/budgetService');
const ApprovalService = require('../services/approvalService');
const SavedAddress = require('../models/SavedAddress');
const { uploadToS3 } = require('../services/s3Storage');
const { sendEmail } = require('../services/emailService');
const { ORDER_STATUS, APPROVAL_STATUS } = require('../config/constants');
const { getEffectiveRateCard } = require('../services/rateCardResolver');
const { logAudit } = require('../services/auditService');

// Auto-save custom shipping address to SavedAddress collection (best-effort, non-fatal)
const autoSaveShippingAddress = async (branchId, override, userId, customerId) => {
  // Use branchId for branch_admin, customerId for central_admin
  const scopeId = branchId || customerId;
  if (!scopeId || !override?.addressLine1) return;
  try {
    const escaped = override.addressLine1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await SavedAddress.findOne({
      branchId: scopeId,
      addressLine1: { $regex: new RegExp(`^${escaped}$`, 'i') },
      pincode: override.pincode,
      isActive: true
    });
    if (existing) {
      existing.usageCount += 1;
      existing.lastUsedAt = new Date();
      await existing.save();
    } else {
      await SavedAddress.create({
        branchId:     scopeId,
        addressLine1: override.addressLine1,
        addressLine2: override.addressLine2 || '',
        city:         override.city,
        state:        override.state,
        pincode:      override.pincode,
        country:      override.country || 'India',
        label:        override.label || `${override.city} Address`,
        createdBy:    userId,
        usageCount:   1,
        lastUsedAt:   new Date()
      });
    }
  } catch (err) {
    console.error('Failed to save custom address — order still placed:', err.message);
  }
};

// Snapshot branch billing/shipping addresses + GSTIN onto an order (non-fatal)
const snapshotBranchAddresses = async (order, shippingOverride) => {
  try {
    // Apply shipping override even if branchId is missing
    if (shippingOverride) {
      order.shippingAddress = {
        addressLine1: shippingOverride.addressLine1 || '',
        addressLine2: shippingOverride.addressLine2 || '',
        city:         shippingOverride.city         || '',
        state:        shippingOverride.state        || '',
        pincode:      shippingOverride.pincode      || '',
        country:      shippingOverride.country      || 'India'
      };
      order.markModified('shippingAddress');
    }

    // Use branchId if available, otherwise fall back to customerId for billing address
    const lookupId = order.branchId || order.customerId;
    if (!lookupId) return;
    const Customer = require('../models/Customer');
    const branch = await Customer.findById(lookupId)
      .select('billToAddress shipToAddress gstin gstTradeName');
    if (!branch) return;

    order.billingAddress = {
      addressLine1: branch.billToAddress?.addressLine1 || '',
      addressLine2: branch.billToAddress?.addressLine2 || '',
      city:         branch.billToAddress?.city         || '',
      state:        branch.billToAddress?.state        || '',
      pincode:      branch.billToAddress?.pincode      || '',
      country:      branch.billToAddress?.country      || 'India'
    };
    order.markModified('billingAddress');
    order.branchGstin  = branch.gstin        || '';
    order.gstTradeName = branch.gstTradeName || '';

    // Only set from branch if no override was provided
    if (!shippingOverride) {
      order.shippingAddress = {
        addressLine1: branch.shipToAddress?.addressLine1 || '',
        addressLine2: branch.shipToAddress?.addressLine2 || '',
        city:         branch.shipToAddress?.city         || '',
        state:        branch.shipToAddress?.state        || '',
        pincode:      branch.shipToAddress?.pincode      || '',
        country:      branch.shipToAddress?.country      || 'India'
      };
      order.markModified('shippingAddress');
    }
  } catch (err) {
    console.error('Address snapshot failed (non-fatal):', err.message);
  }
};

const createOrder = async (req, res) => {
  try {
    const { orderType } = req.body;

    // ── AD-HOC ORDER BRANCH ──────────────────────────────────────────────
    if (orderType === 'adhoc') {
      const placerRole = req.user.role || req.user.userType;

      // super_admin cannot place ad-hoc orders
      if (placerRole === 'super_admin') {
        return res.status(403).json({ error: 'Super admins cannot place ad-hoc orders' });
      }

    // adhocDetails may arrive as a JSON string when sent via FormData
      const { adhocDetails: rawAdhoc } = req.body;
      const adhocDetails = typeof rawAdhoc === 'string' ? JSON.parse(rawAdhoc) : rawAdhoc;

      // Explicit field-level validation (belt-and-suspenders beyond Zod)
      const { itemName, itemDescription, quantity, unit, estimatedPrice, justification, urgency } = adhocDetails || {};
      if (!itemName || !String(itemName).trim()) {
        return res.status(400).json({ error: 'adhocDetails.itemName is required' });
      }
      if (!itemDescription || !String(itemDescription).trim()) {
        return res.status(400).json({ error: 'adhocDetails.itemDescription is required' });
      }
      if (!quantity || Number(quantity) <= 0) {
        return res.status(400).json({ error: 'adhocDetails.quantity must be greater than 0' });
      }
      if (!unit || !String(unit).trim()) {
        return res.status(400).json({ error: 'adhocDetails.unit is required' });
      }
      // estimatedPrice only required for central_admin (as target price)
      if (placerRole === 'central_admin') {
        if (!estimatedPrice || Number(estimatedPrice) <= 0) {
          return res.status(400).json({ error: 'adhocDetails.estimatedPrice (target price) is required for central admin requests' });
        }
      }
      if (!justification || String(justification).trim().length < 20) {
        return res.status(400).json({ error: 'adhocDetails.justification must be at least 20 characters' });
      }
      if (!urgency || !['normal', 'urgent'].includes(urgency)) {
        return res.status(400).json({ error: 'adhocDetails.urgency must be normal or urgent' });
      }

      // For branch_admin: no price known yet — grandTotal = 0
      // For central_admin: use their target price as initial grandTotal
      const targetPrice  = placerRole === 'central_admin' ? Number(estimatedPrice) : null;
      const totalAmount  = targetPrice ? targetPrice * Number(quantity) : 0;
      const customerId   = req.user.customerId?._id || req.user.customerId || null;
      const branchId     = req.user.branchId?._id   || req.user.branchId   || null;

      // Build approval chain based on placer role
      let approvals;
      if (placerRole === 'branch_admin') {
        approvals = [
          { level: 1, approverRole: 'central_admin', approverId: null, status: APPROVAL_STATUS.PENDING,  isRequired: true },
          { level: 2, approverRole: 'super_admin',   approverId: null, status: APPROVAL_STATUS.PENDING,  isRequired: true }
        ];
      } else {
        // central_admin — Level 1 auto-approved
        approvals = [
          {
            level: 1,
            approverRole: 'central_admin',
            approverId:   req.user._id,
            status:       APPROVAL_STATUS.APPROVED,
            comments:     'Auto-approved — requested by Central Admin',
            timestamp:    new Date(),
            isRequired:   true
          },
          { level: 2, approverRole: 'super_admin', approverId: null, status: APPROVAL_STATUS.PENDING, isRequired: true }
        ];
      }

      const order = new Order({
        orderType:      'adhoc',
        customerId,
        branchId,
        placedBy:       req.user._id,
        requiresApproval: true,
        approvalStatus: 'pending',
        status:         ORDER_STATUS.PENDING_APPROVAL,
        adhocDetails: {
          itemName:        String(itemName).trim(),
          itemDescription: String(itemDescription).trim(),
          quantity:        Number(quantity),
          unit:            String(unit).trim(),
          estimatedPrice:  targetPrice,
          targetPrice:     targetPrice,
          quotedPrice:     null,
          justification:   String(justification).trim(),
          urgency
        },
        items: [],   // empty for adhoc
        totals: {
          subtotal:      totalAmount,
          totalDiscount: 0,
          taxableAmount: totalAmount,
          gstTotal:      0,
          grandTotal:    totalAmount
        },
        approvals
      });

      order.timeline.push({
        status:    ORDER_STATUS.PENDING_APPROVAL,
        timestamp: new Date(),
        updatedBy: req.user._id,
        comments:  'Ad-hoc request created'
      });

      await order.save();

      // Snapshot branch addresses onto the order
      await snapshotBranchAddresses(order, req.body.shippingAddressOverride);
      await order.save({ validateModifiedOnly: true });

      // Auto-save custom address if override was provided
      if (req.body.shippingAddressOverride) {
        await autoSaveShippingAddress(order.branchId, req.body.shippingAddressOverride, req.user._id, customerId);
      }

      // Upload reference image if provided
      if (req.file) {
        try {
          const uploadResult = await uploadToS3(req.file, 'adhoc-references');
          order.adhocDetails.referenceImageUrl = uploadResult.url;
          order.adhocDetails.referenceImageSize = uploadResult.size;
          await order.save({ validateModifiedOnly: true });
        } catch (imgErr) {
          console.error('Adhoc reference image upload failed:', imgErr.message);
          // Non-fatal — order is already saved, image is just missing
        }
      }

      // ── Catalogue absorption check (background, never throws) ──────────
      try {
        const Notification = require('../models/Notification');
        // Item model may not exist yet — guard with a try/catch inside
        let Item;
        try { Item = require('../models/Item'); } catch (_) { Item = null; }

        if (Item) {
          const existingTempItem = await Item.findOne({
            isTemporary: true,
            name: { $regex: new RegExp(`^${adhocDetails.itemName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
          });

          if (existingTempItem) {
            existingTempItem.requestCount = (existingTempItem.requestCount || 0) + 1;
            await existingTempItem.save();

            if (existingTempItem.requestCount >= 3) {
              await Notification.create({
                recipientRole: 'super_admin',
                type:          'catalogue_suggestion',
                message:       `"${existingTempItem.name}" has been requested ${existingTempItem.requestCount} times. Consider adding it to the catalogue.`,
                itemId:        existingTempItem._id
              });
            }
          }
        }
      } catch (err) {
        console.error('Catalogue absorption check failed:', err.message);
      }

      const populatedOrder = await Order.findById(order._id)
        .populate('placedBy', 'firstName lastName email');

      // Audit: adhoc order placed
      const adhocCustomerId = order.customerId;
      if (adhocCustomerId) {
        logAudit({
          customerId: adhocCustomerId,
          branchId: order.branchId || null,
          actor: req.user,
          category: 'order',
          action: 'order.placed',
          description: `Ad-hoc order ${order.orderNumber} placed by ${req.user.firstName || ''} ${req.user.lastName || ''} — "${adhocDetails.itemName}" x${adhocDetails.quantity}`,
          entityType: 'order',
          entityId: order._id,
          entityRef: order.orderNumber,
          metadata: { orderType: 'adhoc', itemName: adhocDetails.itemName, quantity: adhocDetails.quantity, urgency: adhocDetails.urgency }
        });
      }

      return res.status(201).json({
        message: 'Ad-hoc request created successfully',
        order:   populatedOrder
      });
    }

    // ── CATALOGUE ORDER BRANCH (existing logic, unchanged) ───────────────
    const { items, locationId, deliveryAddress, purchaseOrderNumber, expectedDeliveryDate } = req.body;

    // For admin users, customerId can be provided in request body (optional)
    // For customer users, use their own customerId
    let customerId;
    if (req.user.role === 'super_admin') {
      customerId = req.body.customerId || null; // Optional for admin users
    } else {
      customerId = req.user.customerId?._id || req.user.customerId || null;
    }

    // Branded-customer validation: deliveryRecipientName required when useCustomBranding === true
    const ChallanBrandingProfile = require('../models/ChallanBrandingProfile');
    const brandingCheck = customerId
      ? await ChallanBrandingProfile.findOne({ customerId }).select('useCustomBranding').lean()
      : null;
    if (brandingCheck?.useCustomBranding === true) {
      const recipientName = req.body.deliveryRecipientName;
      if (!recipientName || !String(recipientName).trim()) {
        return res.status(400).json({ error: 'deliveryRecipientName is required for branded customers' });
      }
    }

    // Fetch products and calculate pricing
    const CustomerProductCatalog = require('../models/CustomerProductCatalog');
    const ClientRateCard = require('../models/ClientRateCard');
    const CategoryMargin = require('../models/CategoryMargin');
    const ItemMarginOverride = require('../models/ItemMarginOverride');
    const ClientMarginProfile = require('../models/ClientMarginProfile');
    const branchId = req.user.branchId?._id || req.user.branchId || null;
    const orderItems = [];
    let subtotal = 0;
    let totalGst = 0;

    // Pre-load margin data
    const allCatMargins = await CategoryMargin.find({ isActive: true }).lean();
    const marginByName = {};
    allCatMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });

    const productIds = items.map(i => i.productId);
    const allItemOverrides = await ItemMarginOverride.find({ productId: { $in: productIds }, isActive: true }).lean();
    const itemOverrideMap = {};
    allItemOverrides.forEach(o => { itemOverrideMap[o.productId.toString()] = o; });

    const clientProfile = customerId ? await ClientMarginProfile.findOne({ customerId, isActive: true }).lean() : null;
    let clientProfileLevel1Set = null;
    if (clientProfile && clientProfile.categories.length > 0) {
      const Category = require('../models/Category');
      const profileCats = await Category.find({ _id: { $in: clientProfile.categories } }).select('level1MainCategory').lean();
      clientProfileLevel1Set = new Set(profileCats.map(c => c.level1MainCategory.toLowerCase()));
    }

    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(400).json({ 
          error: `Product ${item.productId} not found`,
          message: 'This product no longer exists. Please remove it from your cart and add fresh products.',
          productId: item.productId
        });
      }

      // Priority 1: Client Rate Card (branch-aware + quantity-aware)
      let unitPrice = null;
      let gstRate = product.pricing.gstRate;
      const clientRateCard = customerId ? await getEffectiveRateCard(customerId, branchId, item.productId) : null;
      if (clientRateCard) {
        unitPrice = clientRateCard.basePrice;
        gstRate = clientRateCard.gstRate;
      }

      // Priority 2: Margin engine (category + item override + client profile + MRP cap)
      if (unitPrice === null) {
        const populatedProduct = await Product.findById(item.productId).populate('categoryId').lean();
        const basePrice = product.pricing.basePrice;
        const mrp = product.pricing.mrp || 0;
        const level1 = populatedProduct?.categoryId?.level1MainCategory || '';
        const catMargin = marginByName[level1.toLowerCase()];
        const itemOverride = itemOverrideMap[product._id.toString()];

        let marginPct = catMargin ? catMargin.marginDefault : 0;
        if (itemOverride) marginPct = itemOverride.overrideMargin;
        const skipMrpCap = itemOverride?.skipMrpCap || false;

        // Client adjustment
        if (clientProfile) {
          const productLevel1 = level1.toLowerCase();
          const appliesToCategory = !clientProfileLevel1Set || clientProfileLevel1Set.has(productLevel1);
          if (appliesToCategory) {
            marginPct = marginPct + clientProfile.marginAdjustment;
            if (marginPct < 0) marginPct = 0;
          }
        }

        if (marginPct > 0 || catMargin || itemOverride) {
          let sellingPrice = basePrice * (1 + marginPct / 100);
          sellingPrice = Math.round(sellingPrice * 100) / 100;
          if (mrp > 0 && !skipMrpCap && sellingPrice > mrp * 0.95) {
            sellingPrice = Math.round(mrp * 0.95 * 100) / 100;
          }
          unitPrice = Math.ceil(sellingPrice);
        } else {
          unitPrice = basePrice;
        }
      }

      const itemSubtotal = unitPrice * item.quantity;
      const gstAmount = (itemSubtotal * gstRate) / 100;
      const itemTotal = itemSubtotal + gstAmount;

      subtotal += itemSubtotal;
      totalGst += gstAmount;

      orderItems.push({
        productId: product._id,
        sku: product.sku,
        name: product.name,
        quantity: item.quantity,
        unitPrice: unitPrice,
        discountPercent: 0,
        discountAmount: 0,
        taxableAmount: itemSubtotal,
        gstRate: product.pricing.gstRate,
        gstAmount: gstAmount,
        totalAmount: itemTotal
      });
    }

    const grandTotal = subtotal + totalGst;

    // Check budget only if locationId is provided
    let budgetCheck = null;
    if (locationId) {
      try {
        budgetCheck = await BudgetService.checkBudget(
          customerId,
          locationId,
          grandTotal
        );
      } catch (err) {
        // Budget check failed, continue without it
        budgetCheck = null;
      }
    }

    // All orders require approval by default
    const requiresApproval = true;

    // Create order object
    const orderData = {
      customerId: customerId,
      branchId,
      requiresApproval,
      approvalStatus: requiresApproval ? 'pending' : 'not_required',
      locationId,
      placedBy: req.user._id,
      items: orderItems,
      totals: {
        subtotal: subtotal,
        totalDiscount: 0,
        taxableAmount: subtotal,
        gstTotal: totalGst,
        grandTotal: grandTotal
      },
      budgetCheck,
      status: ORDER_STATUS.DRAFT,
      ...(req.body.deliveryRecipientName ? { deliveryRecipientName: String(req.body.deliveryRecipientName).trim() } : {})
    };

    if (purchaseOrderNumber) {
      orderData.purchaseOrder = { number: purchaseOrderNumber };
    }

    const order = new Order(orderData);

    // Determine required approvals
    let requiredApprovals = [];
    try {
      requiredApprovals = await ApprovalService.determineApprovals(order, req.user);
      order.approvals = requiredApprovals;
    } catch (err) {
      // Approval service failed, continue without approvals
      order.approvals = [];
    }

    // Set initial status - all orders start as pending approval
    order.status = ORDER_STATUS.PENDING_APPROVAL;

    // Add initial timeline entry
    order.timeline.push({
      status: order.status,
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: 'Order created'
    });

    await order.save();

    // Snapshot branch addresses onto the order
    await snapshotBranchAddresses(order, req.body.shippingAddressOverride);
    await order.save({ validateModifiedOnly: true });

    // Auto-save custom address if override was provided
    if (req.body.shippingAddressOverride) {
      await autoSaveShippingAddress(order.branchId, req.body.shippingAddressOverride, req.user._id, customerId);
    }

    // Update budget usage only if locationId is provided
    if (locationId) {
      await BudgetService.updateLocationBudgetUsage(customerId, locationId);
    }

    // Send approval notifications if needed
    if (requiredApprovals.length > 0) {
      try {
        const { sendNotification } = require('../services/notificationService');
        const placerRole = req.user.role || req.user.userType;
        // Notify central_admin if branch_admin placed the order
        if (placerRole === 'branch_admin') {
          await sendNotification({
            recipientRole: 'central_admin',
            type: 'order_pending_approval',
            title: 'New Order Awaiting Approval',
            message: `Order #${order.orderNumber} placed by ${req.user.firstName || ''} ${req.user.lastName || ''} requires your approval. Total: ₹${grandTotal.toLocaleString()}`,
            data: { orderId: order._id }
          });
        }
        // Notify super_admin if central_admin placed the order
        if (placerRole === 'central_admin') {
          await sendNotification({
            recipientRole: 'super_admin',
            type: 'order_pending_approval',
            title: 'New Order Awaiting Approval',
            message: `Order #${order.orderNumber} placed by ${req.user.firstName || ''} ${req.user.lastName || ''} requires your approval. Total: ₹${grandTotal.toLocaleString()}`,
            data: { orderId: order._id }
          });
        }
      } catch (notifErr) {
        console.error('Order placement notification failed (non-fatal):', notifErr.message);
      }
    }

    const populatedOrder = await Order.findById(order._id)
      .populate('placedBy', 'firstName lastName email')
      .populate({ path: 'items.productId', populate: { path: 'categoryId' } });

    // Audit: catalogue order placed
    if (customerId) {
      logAudit({
        customerId,
        branchId: order.branchId || null,
        actor: req.user,
        category: 'order',
        action: 'order.placed',
        description: `Order ${order.orderNumber} placed by ${req.user.firstName || ''} ${req.user.lastName || ''} — ${orderItems.length} item(s), ₹${grandTotal.toLocaleString()}`,
        entityType: 'order',
        entityId: order._id,
        entityRef: order.orderNumber,
        metadata: { itemCount: orderItems.length, grandTotal }
      });
    }

    res.status(201).json({
      message: 'Order created successfully',
      order: populatedOrder
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const exportOrdersExcel = async (req, res) => {
  try {
    const ExcelJS = require('exceljs');
    const { status, customerId, startDate, endDate } = req.query;

    const query = { parentOrderId: null };
    if (status) query.status = status === 'pending' ? 'pending_approval' : status;
    if (customerId) query.customerId = customerId;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate)   query.createdAt.$lte = new Date(endDate);
    }

    const orders = await Order.find(query)
      .populate('customerId', 'companyName customerCode')
      .populate('branchId',   'branchName branchCode')
      .populate('items.productId', 'name sku')
      .sort({ createdAt: -1 })
      .lean();

    // Manually populate placedBy — skips invalid ObjectIds like the hardcoded 'admin' string
    const User = require('../models/User');
    const placedByIds = [...new Set(
      orders.map(o => o.placedBy).filter(id => id && mongoose.isValidObjectId(id))
    )];
    const placedByUsers = placedByIds.length
      ? await User.find({ _id: { $in: placedByIds } }).select('firstName lastName email role').lean()
      : [];
    const placedByMap = {};
    placedByUsers.forEach(u => { placedByMap[u._id.toString()] = u; });
    orders.forEach(o => {
      if (o.placedBy && mongoose.isValidObjectId(o.placedBy)) {
        o.placedBy = placedByMap[o.placedBy.toString()] || o.placedBy;
      }
    });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'TradeNXT';
    const ws = wb.addWorksheet('Orders');

    ws.columns = [
      { header: 'Order Number',        key: 'orderNumber',        width: 26 },
      { header: 'Order Date',          key: 'orderDate',          width: 14 },
      { header: 'Order Type',          key: 'orderType',          width: 12 },
      { header: 'Status',              key: 'status',             width: 18 },
      { header: 'Approval Status',     key: 'approvalStatus',     width: 16 },
      { header: 'Company',             key: 'company',            width: 28 },
      { header: 'Branch',              key: 'branch',             width: 20 },
      { header: 'Placed By',           key: 'placedBy',           width: 22 },
      { header: 'Placer Email',        key: 'placerEmail',        width: 28 },
      { header: 'Placer Role',         key: 'placerRole',         width: 16 },
      { header: 'Items Summary',       key: 'itemsSummary',       width: 48 },
      { header: 'Item Count',          key: 'itemCount',          width: 12 },
      { header: 'Subtotal (₹)',        key: 'subtotal',           width: 14 },
      { header: 'Total Discount (₹)',  key: 'totalDiscount',      width: 16 },
      { header: 'Taxable Amount (₹)',  key: 'taxableAmount',      width: 16 },
      { header: 'GST Total (₹)',       key: 'gstTotal',           width: 14 },
      { header: 'Grand Total (₹)',     key: 'grandTotal',         width: 14 },
      { header: 'Shipping Address',    key: 'shippingAddress',    width: 40 },
      { header: 'Shipping City',       key: 'shippingCity',       width: 16 },
      { header: 'Shipping State',      key: 'shippingState',      width: 16 },
      { header: 'Shipping Pincode',    key: 'shippingPincode',    width: 14 },
      { header: 'GSTIN',               key: 'gstin',              width: 20 },
      { header: 'Delivery Recipient',  key: 'deliveryRecipient',  width: 28 },
      { header: 'Assigned Vendor',     key: 'assignedVendor',     width: 24 },
      { header: 'Challan Number',      key: 'challanNumber',      width: 22 },
      { header: 'Invoice Status',      key: 'invoiceStatus',      width: 16 },
      { header: 'PO Number',           key: 'poNumber',           width: 18 },
      { header: 'Created At',          key: 'createdAt',          width: 20 },
      { header: 'Updated At',          key: 'updatedAt',          width: 20 },
    ];

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 20;

    for (const order of orders) {
      const sa = order.shippingAddress || {};
      let itemsSummary;
      if (order.orderType === 'adhoc') {
        const ad = order.adhocDetails || {};
        itemsSummary = `${ad.itemName || 'Ad-Hoc'} x${ad.quantity || 1} ${ad.unit || ''}`;
      } else {
        itemsSummary = (order.items || []).map(i => {
          const name = i.productId?.name || i.name || 'Product';
          return `${name} x${i.quantity}`;
        }).join(', ');
      }

      ws.addRow({
        orderNumber:       order.orderNumber || '',
        orderDate:         order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : '',
        orderType:         order.orderType === 'adhoc' ? 'Ad-Hoc' : 'Catalogue',
        status:            order.status || '',
        approvalStatus:    order.approvalStatus || '',
        company:           order.customerId?.companyName || '',
        branch:            order.branchId?.branchName   || 'HQ',
        placedBy:          order.placedBy ? `${order.placedBy.firstName || ''} ${order.placedBy.lastName || ''}`.trim() : '',
        placerEmail:       order.placedBy?.email || '',
        placerRole:        order.placedBy?.role  || '',
        itemsSummary,
        itemCount:         order.orderType === 'adhoc' ? (order.adhocDetails?.quantity || 1) : (order.items?.length || 0),
        subtotal:          order.totals?.subtotal      || 0,
        totalDiscount:     order.totals?.totalDiscount || 0,
        taxableAmount:     order.totals?.taxableAmount || 0,
        gstTotal:          order.totals?.gstTotal      || 0,
        grandTotal:        order.totals?.grandTotal    || 0,
        shippingAddress:   [sa.addressLine1, sa.addressLine2].filter(Boolean).join(', '),
        shippingCity:      sa.city    || '',
        shippingState:     sa.state   || '',
        shippingPincode:   sa.pincode || '',
        gstin:             order.branchGstin || '',
        deliveryRecipient: order.deliveryRecipientName || '',
        assignedVendor:    order.assignedVendorName || (order.vendors?.[0]?.vendorName) || '',
        challanNumber:     order.deliveryChallanNumber || '',
        invoiceStatus:     order.invoiceStatus || '',
        poNumber:          order.purchaseOrder?.number || '',
        createdAt:         order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '',
        updatedAt:         order.updatedAt ? new Date(order.updatedAt).toLocaleString('en-IN') : '',
      });
    }

    // Zebra-stripe data rows
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      if (rowNumber % 2 === 0) {
        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      row.alignment = { vertical: 'middle', wrapText: false };
    });

    // Freeze header row
    ws.views = [{ state: 'frozen', ySplit: 1 }];

    const fileName = `orders-${new Date().toISOString().split('T')[0]}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getOrders = async (req, res) => {
  try {
    if (req.user.role === 'vendor' || req.user.userType === 'vendor') {
      return res.status(403).json({ error: 'Vendors must use the vendor portal to view orders' });
    }
    const { page = 1, limit = 10, status, customerId, locationId, startDate, endDate } = req.query;
    
    let query = {};

    // Role-based filtering
    if (req.user.role === 'central_admin' || req.user.role === 'branch_admin') {
      query.customerId = req.user.customerId;
      const userBranchId = req.user.branchId?._id || req.user.branchId || null;

      if (req.user.role === 'central_admin') {
        // Central admin at HQ (no branchId): sees orders where branchId is null (HQ-level orders)
        // Central admin at branch: sees orders where branchId matches their branch
        if (userBranchId) {
          query.branchId = userBranchId;
        } else {
          query.branchId = null;
        }
      } else if (req.user.role === 'branch_admin') {
        // Branch admin only sees their own orders
        query.placedBy = req.user._id;
      }
    }

    // Admin can filter by customer
    if ((req.user.role === 'super_admin') && customerId) {
      query.customerId = customerId;
    }

    // Hide orders pending central admin approval from super admin
    // Allow through if vendor already assigned (super_admin needs to approve after assigning)
    if (req.user.role === 'super_admin') {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { requiresApproval: false },
          { approvalStatus: { $ne: 'pending' } },
          { routingStatus: 'assigned' },
          { 'approvals': { $not: { $elemMatch: { approverRole: 'central_admin', status: 'pending' } } } }
        ]
      });
    }

    // Hide child orders (split orders) — they are shown within their parent
    query.parentOrderId = null;

    if (status) query.status = status;
    if (locationId) query.locationId = locationId;
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    // For central_admin, include approvals so frontend can show approve/reject buttons
    const selectFields = req.user.role === 'central_admin' ? '-timeline' : '-timeline -approvals';

    const orders = await Order.find(query)
      .populate('customerId', 'companyName customerCode')
      .populate('placedBy', 'firstName lastName role')
      .populate('branchId', 'branchName branchCode')
      .select(selectFields)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Order.countDocuments(query);

    // Attach vendor order statuses for timeline display
    const VendorOrder = require('../models/VendorOrder');
    const orderIds = orders.map(o => o._id);
    const vendorOrders = await VendorOrder.find({ orderId: { $in: orderIds }, isActive: true }).select('orderId vendorStatus').lean();
    const voMap = {};
    for (const vo of vendorOrders) {
      const key = vo.orderId.toString();
      if (!voMap[key]) voMap[key] = [];
      voMap[key].push(vo.vendorStatus);
    }
    const ordersWithVendorStatus = orders.map(o => {
      const obj = o.toObject();
      if (voMap[o._id.toString()]) obj.vendorOrderStatuses = voMap[o._id.toString()];
      return obj;
    });

    res.json({
      orders: ordersWithVendorStatus,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('customerId', 'companyName customerCode')
      .populate('placedBy', 'firstName lastName email role')
      .populate('branchId', 'branchName branchCode')
      .populate({ path: 'items.productId', populate: { path: 'categoryId' } })
      .populate('childOrderIds', 'orderNumber status assignedVendorName totals items createdAt')
      .populate('parentOrderId', 'orderNumber')
      .populate('vendorRejections.vendorId', 'companyName vendorCode');

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Scope check: central_admin and branch_admin can only see their own customer's orders
    const role = req.user.role || req.user.userType;
    if (role === 'central_admin' || role === 'branch_admin') {
      const orderCustomerId = (order.customerId?._id || order.customerId)?.toString();
      const userCustomerId = (req.user.customerId?._id || req.user.customerId)?.toString();
      if (orderCustomerId && userCustomerId && orderCustomerId !== userCustomerId) {
        return res.status(404).json({ error: 'Order not found' });
      }
    }

    // Hide orders pending central admin approval from super admin
    // (but not if vendor has already been assigned — super_admin needs to approve after assigning)
    if (req.user.role === 'super_admin' && order.requiresApproval && order.approvalStatus === 'pending' && order.routingStatus !== 'assigned') {
      const hasPendingCentralApproval = order.approvals.some(
        a => a.approverRole === 'central_admin' && a.status === 'pending'
      );
      if (hasPendingCentralApproval) {
        return res.status(404).json({ error: 'Order not found' });
      }
    }

    // Manually populate approvals and timeline, handling hardcoded admin
    const populatedOrder = order.toObject();

    // Overlay current product images onto order items (images may have been added after order was placed)
    const productIds = populatedOrder.items
      .map(item => item.productId?._id || item.productId)
      .filter(Boolean);
    if (productIds.length > 0) {
      const currentProducts = await Product.find(
        { _id: { $in: productIds } },
        { images: 1 }
      ).lean();
      const imageMap = {};
      currentProducts.forEach(p => { imageMap[p._id.toString()] = p.images; });
      populatedOrder.items = populatedOrder.items.map(item => {
        const pid = (item.productId?._id || item.productId)?.toString();
        if (pid && imageMap[pid]) {
          item.productId = { ...(item.productId || {}), images: imageMap[pid] };
        }
        return item;
      });
    }
    
    // Populate approvals
    for (let i = 0; i < populatedOrder.approvals.length; i++) {
      const approval = populatedOrder.approvals[i];
      if (approval.approverId && approval.approverId !== 'admin') {
        try {
          const User = require('../models/User');
          const approver = await User.findById(approval.approverId).select('firstName lastName email role');
          if (approver) {
            populatedOrder.approvals[i].approverId = approver;
          }
        } catch (err) {
          // Keep original approverId if population fails
        }
      } else if (approval.approverId === 'admin') {
        populatedOrder.approvals[i].approverId = {
          _id: 'admin',
          firstName: 'TradeNXT',
          lastName: 'Admin',
          email: 'admin@tradenxt.com',
          role: 'super_admin'
        };
      }
    }

    // Populate timeline
    for (let i = 0; i < populatedOrder.timeline.length; i++) {
      const entry = populatedOrder.timeline[i];
      if (entry.updatedBy && entry.updatedBy !== 'admin') {
        try {
          const User = require('../models/User');
          const user = await User.findById(entry.updatedBy).select('firstName lastName');
          if (user) {
            populatedOrder.timeline[i].updatedBy = user;
          }
        } catch (err) {
          // Keep original updatedBy if population fails
        }
      } else if (entry.updatedBy === 'admin') {
        populatedOrder.timeline[i].updatedBy = {
          _id: 'admin',
          firstName: 'TradeNXT',
          lastName: 'Admin'
        };
      }
    }

    // Populate approvedBy
    if (populatedOrder.approvedBy === 'admin') {
      populatedOrder.approvedBy = {
        _id: 'admin',
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com',
        role: 'super_admin'
      };
    } else if (populatedOrder.approvedBy) {
      try {
        const User = require('../models/User');
        const approver = await User.findById(populatedOrder.approvedBy).select('firstName lastName email role');
        if (approver) {
          populatedOrder.approvedBy = approver;
        }
      } catch (err) {
        // Keep original approvedBy if population fails
      }
    }

    // Include vendor order status for timeline tracking
    const VendorOrder = require('../models/VendorOrder');
    const vendorOrders = await VendorOrder.find({ orderId: order._id, isActive: true }).select('vendorStatus acknowledgedAt acceptedAt').lean();
    if (vendorOrders.length > 0) {
      populatedOrder.vendorOrderStatuses = vendorOrders.map(vo => vo.vendorStatus);
    }

    res.json({ order: populatedOrder });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const approveOrder = async (req, res) => {
  try {
    const { comments, targetPrice } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Check if order is in approvable state before proceeding
    if (order.status !== ORDER_STATUS.PENDING_APPROVAL && order.approvalStatus !== 'pending') {
      return res.status(400).json({
        error: `Order is not pending approval. Current status: ${order.status}, approval status: ${order.approvalStatus}`
      });
    }

    // For adhoc orders being approved by central_admin, targetPrice is required
    const approverRole = req.user.role || req.user.userType;
    if (order.orderType === 'adhoc' && approverRole === 'central_admin') {
      if (!targetPrice || Number(targetPrice) <= 0) {
        return res.status(400).json({
          error: 'Target price is required when approving an ad-hoc request',
          code: 'TARGET_PRICE_REQUIRED'
        });
      }
      // Store target price and update totals so super_admin sees it as reference
      order.adhocDetails.targetPrice  = Number(targetPrice);
      order.adhocDetails.estimatedPrice = Number(targetPrice);
      const qty = order.adhocDetails.quantity;
      order.totals.subtotal      = Number(targetPrice) * qty;
      order.totals.taxableAmount = Number(targetPrice) * qty;
      order.totals.grandTotal    = Number(targetPrice) * qty;
    }

    // Verify approver has a valid pending approval in the chain
    const hasPendingForRole = order.approvals.some(
      a => a.status === APPROVAL_STATUS.PENDING && (
        a.approverRole === approverRole ||
        (a.approverId && a.approverId.toString() === req.user._id.toString())
      )
    );
    // Super admin can always approve any pending
    const hasPendingAny = order.approvals.some(a => a.status === APPROVAL_STATUS.PENDING);

    if (!hasPendingForRole && !(approverRole === 'super_admin' && hasPendingAny)) {
      return res.status(400).json({
        error: 'No pending approval found for your role. This order may have already been approved or requires a different approver.',
        code: 'NO_PENDING_APPROVAL'
      });
    }

    // Central admin can only approve orders at their branch level
    if (approverRole === 'central_admin') {
      const approverBranchId = (req.user.branchId?._id || req.user.branchId || null)?.toString() || null;
      const orderBranchId = order.branchId?.toString() || null;
      if (approverBranchId !== orderBranchId) {
        return res.status(403).json({
          error: 'You can only approve orders from your own branch/headquarters.',
          code: 'BRANCH_MISMATCH'
        });
      }
    }

    const result = await ApprovalService.processApproval(
      order,
      req.user._id,
      APPROVAL_STATUS.APPROVED,
      comments || ''
    );

    res.json(result);

  } catch (error) {
    console.error('[approveOrder] Error:', error.message);
    res.status(400).json({ error: error.message });
  }
};

const rejectOrder = async (req, res) => {
  try {
    const { comments, rejectionReason } = req.body;
    // Accept either 'comments' or 'rejectionReason' from the request body
    const reason = comments || rejectionReason;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!reason) {
      return res.status(400).json({ error: 'Comments are required for rejection' });
    }

    // Central admin can only reject orders at their branch level
    const rejecterRole = req.user.role || req.user.userType;
    if (rejecterRole === 'central_admin') {
      const rejecterBranchId = (req.user.branchId?._id || req.user.branchId || null)?.toString() || null;
      const orderBranchId = order.branchId?.toString() || null;
      if (rejecterBranchId !== orderBranchId) {
        return res.status(403).json({
          error: 'You can only reject orders from your own branch/headquarters.',
          code: 'BRANCH_MISMATCH'
        });
      }
    }

    // Ad-hoc orders require an explicit rejection reason
    if (order.orderType === 'adhoc' && (!reason || !reason.trim())) {
      return res.status(400).json({
        error: 'Rejection reason is required for ad-hoc requests'
      });
    }

    const result = await ApprovalService.processApproval(
      order,
      req.user._id,
      APPROVAL_STATUS.REJECTED,
      reason
    );

    res.json(result);

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { status, comments } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Check delivery proof before marking as delivered
    if (status === ORDER_STATUS.DELIVERED && !order.deliveryProof?.imageUrl) {
      return res.status(400).json({ 
        error: 'Delivery proof photo is required before marking order as delivered' 
      });
    }

    // Block processing for adhoc orders unless quote is approved
    if (order.orderType === 'adhoc' && status === ORDER_STATUS.PROCESSING) {
      if (order.adhocDetails?.quoteApprovalStatus !== 'approved') {
        return res.status(400).json({
          error: 'Cannot move to processing: quote must be approved by central admin first'
        });
      }
    }

    // Block direct transitions to/from quote statuses via this endpoint
    if ([ORDER_STATUS.PENDING_QUOTE_APPROVAL, ORDER_STATUS.QUOTE_REJECTED].includes(status)) {
      return res.status(400).json({ error: 'Quote statuses are managed via the quote endpoints, not status update' });
    }

    // Validate status transition
    const validTransitions = {
      [ORDER_STATUS.APPROVED]: [ORDER_STATUS.PROCESSING],
      [ORDER_STATUS.PROCESSING]: [ORDER_STATUS.PARTIALLY_SHIPPED, ORDER_STATUS.SHIPPED],
      [ORDER_STATUS.PARTIALLY_SHIPPED]: [ORDER_STATUS.SHIPPED],
      [ORDER_STATUS.SHIPPED]: [ORDER_STATUS.DELIVERED]
    };

    if (!validTransitions[order.status]?.includes(status)) {
      return res.status(400).json({ 
        error: `Invalid status transition from ${order.status} to ${status}` 
      });
    }

    const prevStatus = order.status;
    order.status = status;
    order._updatedBy = req.user._id;
    order._statusComment = comments || `Status updated to ${status}`;

    await order.save();

    // Audit: order status change
    const statusCustomerId = order.customerId?._id || order.customerId;
    if (statusCustomerId) {
      logAudit({
        customerId: statusCustomerId,
        branchId: order.branchId || null,
        actor: req.user,
        category: 'order',
        action: `order.${status}`,
        description: `Order ${order.orderNumber} status changed from ${prevStatus} to ${status}`,
        entityType: 'order',
        entityId: order._id,
        entityRef: order.orderNumber,
        metadata: { from: prevStatus, to: status, comments: comments || null }
      });
    }

    // Sync parent order status if this is a child order
    if (order.parentOrderId) {
      try {
        const parentOrder = await Order.findById(order.parentOrderId);
        if (parentOrder && parentOrder.childOrderIds?.length > 0) {
          const childOrders = await Order.find({ _id: { $in: parentOrder.childOrderIds } });
          const statusRank = { approved: 1, processing: 2, shipped: 3, delivered: 4 };
          const childRanks = childOrders.map(c => statusRank[c.status]).filter(r => r != null);
          if (childRanks.length > 0) {
            const minRank = Math.min(...childRanks);
            const rankToStatus = { 1: 'approved', 2: 'processing', 3: 'shipped', 4: 'delivered' };
            const targetStatus = rankToStatus[minRank];
            const parentRank = statusRank[parentOrder.status] || 0;
            if (targetStatus && minRank > parentRank) {
              parentOrder.status = targetStatus;
              parentOrder._statusComment = `All split orders reached ${targetStatus}`;
              await parentOrder.save();
            }
          }
        }
      } catch (syncErr) {
        console.error('Parent order sync failed (non-fatal):', syncErr.message);
      }
    }

    // Only sync VendorOrder statuses for non-split (non-parent) orders.
    // Split parent orders must NOT cascade status to child vendor orders.
    // For split orders, each vendor manages their own status independently.
    const isSplitParent = order.childOrderIds && order.childOrderIds.length > 0;

    if (!isSplitParent) {
      try {
        const VendorOrder = require('../models/VendorOrder');
        const vendorOrderService = require('../services/vendorOrderService');

        // Ensure VendorOrder exists when moving to processing
        if (status === ORDER_STATUS.PROCESSING) {
          if (order.vendors && order.vendors.length > 0) {
            await vendorOrderService.createFromApprovedOrder(order);
          }
        }

        // Sync VendorOrder statuses to match admin dashboard status changes
        const adminStatusToVendorStatus = {
          [ORDER_STATUS.PROCESSING]: { target: 'accepted', from: ['pending', 'acknowledged'], extras: { acceptedAt: new Date(), acknowledgedAt: new Date() } },
          [ORDER_STATUS.SHIPPED]: { target: 'dispatched', from: ['pending', 'acknowledged', 'accepted', 'packing'] },
          [ORDER_STATUS.DELIVERED]: { target: 'delivered', from: ['pending', 'acknowledged', 'accepted', 'packing', 'dispatched'], extras: { actualDeliveryDate: new Date() } }
        };

        const sync = adminStatusToVendorStatus[status];
        if (sync) {
          await VendorOrder.updateMany(
            { orderId: order._id, vendorStatus: { $in: sync.from }, isActive: true },
            { $set: { vendorStatus: sync.target, ...sync.extras } }
          );
        }
      } catch (voErr) {
        console.error('VendorOrder sync on status update failed (non-fatal):', voErr.message);
      }
    }

    // Auto-generate delivery challan + invoice when order is marked as delivered
    if (status === ORDER_STATUS.DELIVERED) {
      try {
        const { generateChallanForOrder } = require('../services/deliveryChallanService');
        await generateChallanForOrder(order, req.user._id);
      } catch (challanError) {
        console.error('Delivery challan generation failed:', challanError.message);
      }
      try {
        const Invoice = require('../models/Invoice');
        const existingInvoice = await Invoice.findOne({ orderId: order._id });
        if (!existingInvoice) {
          const { generateInvoiceForOrder } = require('../services/autoInvoiceService');
          await generateInvoiceForOrder(order, req.user._id, new Date());
        }
      } catch (invoiceError) {
        console.error('Auto invoice generation failed:', invoiceError.message);
      }

      // Auto-create payment records (ClientPayment + VendorPayment)
      try {
        const { createPaymentRecordsOnDelivery } = require('../services/paymentService');
        const freshOrder = await Order.findById(order._id);
        await createPaymentRecordsOnDelivery(freshOrder);
      } catch (payErr) {
        console.error('Payment record creation failed (non-fatal):', payErr.message);
      }

      // Deduct from budget on delivery
      try {
        const freshOrder = await Order.findById(order._id);
        await BudgetService.deductBudgetOnDelivery(freshOrder);
      } catch (budgetErr) {
        console.error('[Budget] Deduction on delivery failed (non-fatal):', budgetErr.message);
      }
    }

    // Re-fetch to get deliveryChallanNumber if just written
    const updatedOrder = await Order.findById(order._id).select('status deliveryChallanNumber');

    res.json({
      message: 'Order status updated successfully',
      order: { id: order._id, status: order.status },
      deliveryChallanNumber: updatedOrder.deliveryChallanNumber || null
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const assignVendor = async (req, res) => {
  try {
    const { vendorId, vendorName, itemIds, expectedDelivery } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Validate item IDs
    const validItemIds = order.items.map(item => item._id.toString());
    const invalidItems = itemIds.filter(id => !validItemIds.includes(id));
    
    if (invalidItems.length > 0) {
      return res.status(400).json({ 
        error: 'Invalid item IDs', 
        invalidItems 
      });
    }

    // Add vendor assignment
    order.vendors.push({
      vendorId,
      vendorName,
      assignedItems: itemIds,
      expectedDelivery: expectedDelivery ? new Date(expectedDelivery) : null
    });

    // Mark as assigned so routeOrder skips the scoring engine on approval
    order.routingStatus = 'assigned';
    order.assignedVendorId = vendorId;
    order.assignedVendorName = vendorName;

    // Add timeline entry
    order.timeline.push({
      status: 'vendor_assigned',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: `Vendor ${vendorName} assigned to ${itemIds.length} items`,
      metadata: { vendorId, itemCount: itemIds.length }
    });

    await order.save();

    // If the order is already approved, immediately create the VendorOrder
    // so it appears on the vendor portal without waiting for a re-approval
    if (order.status === ORDER_STATUS.APPROVED) {
      try {
        const vendorOrderService = require('../services/vendorOrderService');
        await vendorOrderService.createFromApprovedOrder(order);
      } catch (voErr) {
        console.error('VendorOrder creation after vendor assignment failed (non-fatal):', voErr.message);
      }
    }

    res.json({
      message: 'Vendor assigned successfully',
      vendorAssignment: order.vendors[order.vendors.length - 1]
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const uploadOrderDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const uploadResult = await uploadToS3(req.file, `orders/${order.orderNumber}`);
    
    if (req.body.documentType === 'purchase_order') {
      order.purchaseOrder.document = uploadResult.filePath;
      order.purchaseOrder.uploadedAt = new Date();
    }

    await order.save();

    res.json({
      message: 'Document uploaded successfully',
      document: {
        fileName: uploadResult.fileName,
        filePath: uploadResult.filePath,
        fileSize: uploadResult.size
      }
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const { reason } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Only allow cancellation for certain statuses
    const cancellableStatuses = [
      ORDER_STATUS.DRAFT,
      ORDER_STATUS.PENDING_APPROVAL,
      ORDER_STATUS.APPROVED
    ];

    if (!cancellableStatuses.includes(order.status)) {
      return res.status(400).json({ 
        error: `Cannot cancel order with status: ${order.status}` 
      });
    }

    const cancelPrevStatus = order.status;
    order.status = ORDER_STATUS.CANCELLED;
    order._updatedBy = req.user._id;
    order._statusComment = reason || 'Order cancelled';

    await order.save();

    // Audit: order cancelled
    const cancelCustomerId = order.customerId?._id || order.customerId;
    if (cancelCustomerId) {
      logAudit({
        customerId: cancelCustomerId,
        branchId: order.branchId || null,
        actor: req.user,
        category: 'order',
        action: 'order.cancelled',
        description: `Order ${order.orderNumber} cancelled (was: ${cancelPrevStatus})${reason ? ` — ${reason}` : ''}`,
        entityType: 'order',
        entityId: order._id,
        entityRef: order.orderNumber,
        metadata: { from: cancelPrevStatus, reason: reason || null }
      });
    }

    // Update budget usage only if locationId exists
    if (order.locationId) {
      await BudgetService.updateLocationBudgetUsage(order.customerId, order.locationId);
    }

    res.json({
      message: 'Order cancelled successfully',
      order: { id: order._id, status: order.status }
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const uploadDeliveryProof = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image uploaded' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== ORDER_STATUS.SHIPPED) {
      return res.status(400).json({ error: 'Order must be in shipped status to upload delivery proof' });
    }

    const uploadResult = await uploadToS3(req.file, `delivery-proofs/${order.orderNumber}`);
    
    order.deliveryProof = {
      imageUrl: uploadResult.url,
      fileSize: uploadResult.size,
      uploadedBy: req.user._id,
      uploadedAt: new Date()
    };

    order.timeline.push({
      status: 'delivery_proof_uploaded',
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments: 'Delivery proof uploaded'
    });

    await order.save({ validateModifiedOnly: true });

    res.json({
      message: 'Delivery proof uploaded successfully',
      deliveryProof: order.deliveryProof
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Validate cart items
const validateCartItems = async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required' });
    }

    const validationResults = [];
    const CustomerProductCatalog = require('../models/CustomerProductCatalog');
    const ClientRateCard = require('../models/ClientRateCard');
    const CategoryMargin = require('../models/CategoryMargin');
    const ItemMarginOverride = require('../models/ItemMarginOverride');
    const ClientMarginProfile = require('../models/ClientMarginProfile');
    const customerId = req.user.customerId?._id || req.user.customerId || null;
    const branchId = req.user.branchId?._id || req.user.branchId || null;

    // Pre-load margin data (mirrors createOrder pre-loop setup)
    const allCatMargins = await CategoryMargin.find({ isActive: true }).lean();
    const marginByName = {};
    allCatMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });

    const productIds = items.map(i => i.productId);
    const allItemOverrides = await ItemMarginOverride.find({ productId: { $in: productIds }, isActive: true }).lean();
    const itemOverrideMap = {};
    allItemOverrides.forEach(o => { itemOverrideMap[o.productId.toString()] = o; });

    const clientProfile = customerId ? await ClientMarginProfile.findOne({ customerId, isActive: true }).lean() : null;
    let clientProfileLevel1Set = null;
    if (clientProfile && clientProfile.categories.length > 0) {
      const Category = require('../models/Category');
      const profileCats = await Category.find({ _id: { $in: clientProfile.categories } }).select('level1MainCategory').lean();
      clientProfileLevel1Set = new Set(profileCats.map(c => c.level1MainCategory.toLowerCase()));
    }

    for (const item of items) {
      const product = await Product.findById(item.productId);
      
      if (!product) {
        validationResults.push({
          productId: item.productId,
          valid: false,
          error: 'Product not found',
          message: 'This product no longer exists in the catalog'
        });
        continue;
      }

      // Check if product is in customer's catalog or has a rate card
      const clientRateCard = customerId ? await getEffectiveRateCard(customerId, branchId, item.productId) : null;
      const catalogEntry = await CustomerProductCatalog.findOne({
        customerId: customerId,
        productId: item.productId,
        isActive: true
      });

      if (!catalogEntry && !clientRateCard && customerId) {
        validationResults.push({
          productId: item.productId,
          valid: false,
          error: 'Product not in your catalog',
          message: 'This product is not available for your company'
        });
        continue;
      }

      // Resolve price: rate card > margin engine > base
      let price = product.pricing.basePrice;
      if (clientRateCard) {
        price = clientRateCard.basePrice;
      } else {
        const populatedProduct = await Product.findById(item.productId).populate('categoryId').lean();
        const basePrice = product.pricing.basePrice;
        const mrp = product.pricing.mrp || 0;
        const level1 = populatedProduct?.categoryId?.level1MainCategory || '';
        const catMargin = marginByName[level1.toLowerCase()];
        const itemOverride = itemOverrideMap[product._id.toString()];

        let marginPct = catMargin ? catMargin.marginDefault : 0;
        if (itemOverride) marginPct = itemOverride.overrideMargin;
        const skipMrpCap = itemOverride?.skipMrpCap || false;

        if (clientProfile) {
          const productLevel1 = level1.toLowerCase();
          const appliesToCategory = !clientProfileLevel1Set || clientProfileLevel1Set.has(productLevel1);
          if (appliesToCategory) {
            marginPct = marginPct + clientProfile.marginAdjustment;
            if (marginPct < 0) marginPct = 0;
          }
        }

        if (marginPct > 0 || catMargin || itemOverride) {
          let sellingPrice = basePrice * (1 + marginPct / 100);
          sellingPrice = Math.round(sellingPrice * 100) / 100;
          if (mrp > 0 && !skipMrpCap && sellingPrice > mrp * 0.95) {
            sellingPrice = Math.round(mrp * 0.95 * 100) / 100;
          }
          price = Math.ceil(sellingPrice);
        } else {
          price = basePrice;
        }
      }

      validationResults.push({
        productId: item.productId,
        valid: true,
        product: {
          _id: product._id,
          name: product.name,
          sku: product.sku,
          price,
          inStock: product.inventory?.stockStatus === 'in_stock'
        }
      });
    }

    const invalidItems = validationResults.filter(r => !r.valid);
    const allValid = invalidItems.length === 0;

    res.json({
      valid: allValid,
      items: validationResults,
      invalidCount: invalidItems.length,
      message: allValid 
        ? 'All cart items are valid' 
        : `${invalidItems.length} item(s) in your cart are no longer available`
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Upload reference image for an ad-hoc order (post-creation)
const uploadAdhocImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    if (order.orderType !== 'adhoc') {
      return res.status(400).json({ error: 'Reference image upload is only for ad-hoc orders' });
    }

    const uploadResult = await uploadToS3(req.file, 'adhoc-references');
    order.adhocDetails.referenceImageUrl = uploadResult.url;
    order.adhocDetails.referenceImageSize = uploadResult.size;

    order.timeline.push({
      status:    order.status,
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments:  'Reference image uploaded'
    });

    await order.save({ validateModifiedOnly: true });

    res.json({
      message:           'Reference image uploaded successfully',
      referenceImageUrl: order.adhocDetails.referenceImageUrl
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Set final quoted price — super_admin only
const quotePrice = async (req, res) => {
  try {
    const { quotedPrice, hsnCode } = req.body;
    const HSN = require('../models/HSN');

    if (!quotedPrice || Number(quotedPrice) <= 0) {
      return res.status(400).json({ error: 'quotedPrice must be a number greater than 0' });
    }
    if (!hsnCode || !/^\d{4}(\d{2}(\d{2})?)?$/.test(hsnCode)) {
      return res.status(400).json({ error: 'hsnCode must be a valid 4, 6, or 8 digit HSN code' });
    }

    const hsn = await HSN.findOne({ hsnCode, isActive: true });
    if (!hsn) {
      return res.status(400).json({ success: false, message: 'Invalid HSN code. Please use a valid active HSN code.' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.orderType !== 'adhoc') return res.status(400).json({ error: 'Price quoting is only applicable to ad-hoc orders' });

    if (order.status !== ORDER_STATUS.APPROVED && order.status !== ORDER_STATUS.QUOTE_REJECTED) {
      return res.status(400).json({ error: `Cannot submit quote when order status is ${order.status}` });
    }

    const isResubmission = order.status === ORDER_STATUS.QUOTE_REJECTED;

    const qty = order.adhocDetails.quantity;
    const grandTotal = Number(quotedPrice) * qty;
    const gstAmount = grandTotal * (hsn.gstRate / 100);
    const grandTotalWithGst = grandTotal + gstAmount;

    order.adhocDetails.quotedPrice         = Number(quotedPrice);
    order.adhocDetails.hsnCode             = hsn.hsnCode;
    order.adhocDetails.hsnDescription      = hsn.description;
    order.adhocDetails.gstPercentage       = hsn.gstRate;
    order.adhocDetails.gstAmount           = gstAmount;
    order.adhocDetails.grandTotalWithGst   = grandTotalWithGst;
    order.adhocDetails.quoteApprovalStatus = 'pending';
    if (isResubmission) order.adhocDetails.quoteRejectionReason = null;

    order.totals.subtotal      = grandTotal;
    order.totals.taxableAmount = grandTotal;
    order.totals.gstTotal      = gstAmount;
    order.totals.grandTotal    = grandTotal;

    order.status = ORDER_STATUS.PENDING_QUOTE_APPROVAL;

    order.timeline.push({
      status:    ORDER_STATUS.PENDING_QUOTE_APPROVAL,
      timestamp: new Date(),
      updatedBy: req.user._id,
      comments:  `Super admin submitted quote: \u20b9${Number(quotedPrice).toLocaleString()}/unit | HSN: ${hsn.hsnCode} | GST: ${hsn.gstRate}% | Grand Total with GST: \u20b9${grandTotalWithGst.toLocaleString()}`
    });

    await order.save({ validateModifiedOnly: true });

    try {
      const Notification = require('../models/Notification');
      const notifType = isResubmission ? 'quote_resubmitted' : 'quote_submitted';
      const notifMsg = isResubmission
        ? `Super admin submitted a revised quote for adhoc order #${order.orderNumber}. Quoted: \u20b9${quotedPrice}/unit | HSN: ${hsn.hsnCode} (${hsn.description}) | GST: ${hsn.gstRate}% | Total: \u20b9${grandTotalWithGst.toLocaleString()}. Please review and approve.`
        : `Super admin submitted a price quote for adhoc order #${order.orderNumber}. Quoted: \u20b9${quotedPrice}/unit | HSN: ${hsn.hsnCode} (${hsn.description}) | GST: ${hsn.gstRate}% | Total: \u20b9${grandTotalWithGst.toLocaleString()}. Please review and approve.`;
      await Notification.create({ recipientRole: 'central_admin', type: notifType, message: notifMsg, itemId: order._id });
    } catch (e) { console.error('Quote notification failed:', e.message); }

    const populatedOrder = await Order.findById(order._id).populate('placedBy', 'firstName lastName email');
    res.json({ message: 'Price quoted successfully', order: populatedOrder });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Approve or reject a quote — central_admin only
const approveQuote = async (req, res) => {
  try {
    const { approved, rejectionReason } = req.body;

    if (typeof approved !== 'boolean') {
      return res.status(400).json({ error: 'approved must be a boolean' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.orderType !== 'adhoc') return res.status(400).json({ error: 'Quote approval is only for ad-hoc orders' });
    if (order.status !== ORDER_STATUS.PENDING_QUOTE_APPROVAL) {
      return res.status(400).json({ message: 'This order is not pending quote approval' });
    }

    const Notification = require('../models/Notification');
    const ad = order.adhocDetails;

    if (approved) {
      ad.quoteApprovalStatus = 'approved';
      order.status = ORDER_STATUS.PROCESSING;

      order.timeline.push({
        status: ORDER_STATUS.PROCESSING,
        timestamp: new Date(),
        updatedBy: req.user._id,
        comments: 'Central admin approved the quoted price. Order moved to processing.'
      });

      try {
        await Notification.create({
          recipientRole: 'branch_admin',
          type: 'quote_approved',
          message: `Your adhoc order #${order.orderNumber} for ${ad.itemName} has been confirmed. HSN: ${ad.hsnCode} (${ad.hsnDescription}) | Quoted Price: \u20b9${ad.quotedPrice}/unit | GST (${ad.gstPercentage}%): \u20b9${ad.gstAmount} | Grand Total: \u20b9${ad.grandTotalWithGst}`,
          itemId: order._id
        });
        await Notification.create({
          recipientRole: 'super_admin',
          type: 'quote_approved',
          message: `Central admin approved the quote for adhoc order #${order.orderNumber}.`,
          itemId: order._id
        });
      } catch (e) { console.error('Notification error:', e.message); }
    } else {
      if (!rejectionReason || rejectionReason.trim().length < 10) {
        return res.status(400).json({ error: 'Rejection reason is required (min 10 characters)' });
      }
      ad.quoteApprovalStatus = 'rejected';
      ad.quoteRejectionReason = rejectionReason.trim();
      order.status = ORDER_STATUS.QUOTE_REJECTED;

      order.timeline.push({
        status: ORDER_STATUS.QUOTE_REJECTED,
        timestamp: new Date(),
        updatedBy: req.user._id,
        comments: `Central admin rejected the quote. Reason: ${rejectionReason.trim()}`
      });

      try {
        await Notification.create({
          recipientRole: 'super_admin',
          type: 'quote_rejected',
          message: `Central admin rejected the quote for adhoc order #${order.orderNumber}. Reason: ${rejectionReason.trim()}. Please revise and resubmit.`,
          itemId: order._id
        });
      } catch (e) { console.error('Notification error:', e.message); }
    }

    await order.save({ validateModifiedOnly: true });
    const populatedOrder = await Order.findById(order._id).populate('placedBy', 'firstName lastName email');
    res.json({ message: approved ? 'Quote approved successfully' : 'Quote rejected', order: populatedOrder });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

module.exports = {
  createOrder,
  getOrders,
  getOrder,
  approveOrder,
  rejectOrder,
  updateOrderStatus,
  assignVendor,
  uploadOrderDocument,
  cancelOrder,
  uploadDeliveryProof,
  validateCartItems,
  quotePrice,
  uploadAdhocImage,
  approveQuote,
  exportOrdersExcel
};