const VendorOrder = require('../models/VendorOrder');
const Vendor = require('../models/Vendor');

const PO_ALLOWED_STATUSES = ['accepted', 'packing', 'dispatched', 'delivered'];

const BUYER = {
  name:    'ProcurAI Technologies Pvt. Ltd.',
  address: 'Easy Works. #349-354 3rd Floor, JMD Megapolis, Sohna Road, Sector 48, Gurgaon Haryana 122018, India',
  gstin:   '06AAQCP0348B1ZM',
  phone:   '8884020208',
  email:   'hello@procurai.tech',
  website: 'www.procurai.tech'
};

const pad = (n) => String(n).padStart(2, '0');
const formatDate = (d) => {
  const dt = new Date(d);
  return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
};

exports.getPurchaseOrder = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) {
      return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });
    }

    const vendorOrder = await VendorOrder.findOne({ _id: req.params.id, vendorId })
      .populate('orderId', 'orderNumber branchId')
      .populate('vendorId', 'companyName gstin address');

    if (!vendorOrder) {
      return res.status(404).json({ success: false, error: 'Vendor order not found' });
    }

    if (!PO_ALLOWED_STATUSES.includes(vendorOrder.vendorStatus)) {
      return res.status(403).json({
        success: false,
        error: 'Purchase Order is only available once the order is accepted'
      });
    }

    const vendor = vendorOrder.vendorId;
    const vendorAddress = vendor?.address
      ? `${vendor.address.addressLine1 || ''}${vendor.address.addressLine2 ? ', ' + vendor.address.addressLine2 : ''}, ${vendor.address.city || ''}, ${vendor.address.state || ''} ${vendor.address.pincode || ''}, ${vendor.address.country || 'India'}`
      : 'Address not available';

    const da = vendorOrder.deliveryAddress || {};
    const deliverToAddress = [
      da.addressLine1,
      da.addressLine2,
      da.city && da.state ? `${da.city}, ${da.state}` : da.city || da.state,
      da.pincode
    ].filter(Boolean).join(', ');

    // Build items — use stored item data (hsnCode already on VendorOrder items)
    const items = vendorOrder.items.map((item, index) => {
      const rate   = item.unitPrice   || 0;
      const qty    = item.quantity    || 0;
      const amount = item.totalPrice  || (rate * qty);
      return {
        srNo:        index + 1,
        description: item.productName || 'Item',
        hsn:         item.hsnCode     || '',
        qty,
        unit:        item.unit        || 'pcs',
        rate,
        amount
      };
    });

    const subTotal = items.reduce((s, i) => s + i.amount, 0);
    const igstRate = 18;
    const igstAmt  = parseFloat((subTotal * igstRate / 100).toFixed(2));
    const total    = parseFloat((subTotal + igstAmt).toFixed(2));

    // PO number: replace leading "VO" with "PO-"
    const poNumber = vendorOrder.vendorOrderNumber.replace(/^VO/, 'PO-');

    res.json({
      success: true,
      data: {
        poNumber,
        date:    formatDate(vendorOrder.acceptedAt || vendorOrder.assignedAt),
        buyer:   BUYER,
        vendor: {
          name:    vendor?.companyName || 'Vendor',
          gstin:   vendor?.gstin       || '',
          address: vendorAddress
        },
        deliverTo: {
          name:    da.branchName    || '',
          address: deliverToAddress || '',
          phone:   da.contactPhone  || '',
          contact: da.contactPerson || ''
        },
        items,
        subTotal: parseFloat(subTotal.toFixed(2)),
        igst: { rate: igstRate, amount: igstAmt },
        total,
        authorizedSignatory: 'Niladri Talukdar'
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
