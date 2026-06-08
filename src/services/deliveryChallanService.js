const DeliveryChallan = require('../models/DeliveryChallan');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const { formatPlaceOfSupply } = require('../utils/gstStateCodes');
const QRCode = require('qrcode');

async function generateChallanForOrder(order, generatedByUserId) {
  // 1. Check if challan already exists
  const existing = await DeliveryChallan.findOne({ orderId: order._id });
  if (existing) {
    console.log(`Challan already exists for order ${order._id}: ${existing.challanNumber}`);
    return existing;
  }

  // 2. Fetch branch/customer for name and address fallback
  const lookupId = order.branchId || order.customerId;
  const branch = lookupId
    ? await Customer.findById(lookupId).select('name gstTradeName companyName shipToAddress gstin')
    : null;

  // 3. Build deliverTo from order snapshot, falling back to branch/customer address if order snapshot is empty
  const shipAddr = order.shippingAddress;
  const hasOrderAddr = shipAddr?.addressLine1 || shipAddr?.city || shipAddr?.state || shipAddr?.pincode;
  const fallback = branch?.shipToAddress;

  const deliverTo = {
    branchName:   branch?.gstTradeName || branch?.name || branch?.companyName || '',
    addressLine1: (hasOrderAddr ? shipAddr.addressLine1 : fallback?.addressLine1) || '',
    addressLine2: (hasOrderAddr ? shipAddr.addressLine2 : fallback?.addressLine2) || '',
    city:         (hasOrderAddr ? shipAddr.city         : fallback?.city)         || '',
    state:        (hasOrderAddr ? shipAddr.state        : fallback?.state)        || '',
    pincode:      (hasOrderAddr ? shipAddr.pincode      : fallback?.pincode)      || '',
    country:      (hasOrderAddr ? shipAddr.country      : fallback?.country)      || 'India',
    gstin:        order.branchGstin  || branch?.gstin || '',
    gstTradeName: order.gstTradeName || branch?.gstTradeName || ''
  };

  // 4. Build placeOfSupply
  const resolvedState = (hasOrderAddr ? shipAddr?.state : fallback?.state) || '';
  const placeOfSupply = formatPlaceOfSupply(order.branchGstin || branch?.gstin, resolvedState);

  // 5. Build items array
  let items = [];

  if (order.orderType === 'catalogue') {
    await order.populate('items.productId', 'name description pricing inventory');
    items = order.items.map((item, index) => ({
      srNo:        index + 1,
      itemName:    item.productId?.name || item.name || 'Item',
      description: item.productId?.description || '',
      hsnCode:     item.hsnCode || item.productId?.pricing?.hsnCode || '',
      quantity:    item.quantity,
      unit:        item.unit || item.productId?.inventory?.unit || 'pcs'
    }));
  }

  if (order.orderType === 'adhoc') {
    items = [{
      srNo:        1,
      itemName:    order.adhocDetails.itemName,
      description: order.adhocDetails.itemDescription || '',
      hsnCode:     order.adhocDetails.hsnCode || '',
      quantity:    order.adhocDetails.quantity,
      unit:        order.adhocDetails.unit || 'pcs'
    }];
  }

  // 6. Total items count
  const totalItemsCount = items.reduce((sum, item) => sum + item.quantity, 0);

  // 7. Create challan
  const challan = await DeliveryChallan.create({
    orderId:        order._id,
    branchId:       order.branchId || null,
    challanDate:    new Date(),
    challanType:    'Sale',
    deliverTo,
    placeOfSupply,
    items,
    totalItemsCount,
    generatedBy:    generatedByUserId,
    status:         'generated'
  });

  // 8. Write challan reference back to order
  await Order.findByIdAndUpdate(order._id, {
    deliveryChallanId:     challan._id,
    deliveryChallanNumber: challan.challanNumber
  });

  // 8b. Generate QR code
  try {
    const baseUrl = process.env.DASHBOARD_URL || process.env.FRONTEND_URL || 'https://tradenxt-dashboard.azurewebsites.net';
    const verificationUrl = `${baseUrl}/challans/${challan._id}`;
    const qrData = JSON.stringify({
      challanNumber: challan.challanNumber,
      orderId: order.orderNumber || order._id.toString(),
      date: challan.challanDate.toISOString().split('T')[0],
      items: challan.totalItemsCount,
      verify: verificationUrl
    });
    const qrCode = await QRCode.toDataURL(qrData, { width: 200, margin: 1 });
    challan.qrCode = qrCode;
    challan.verificationUrl = verificationUrl;
    await challan.save();
  } catch (qrErr) {
    console.error('QR code generation failed (non-fatal):', qrErr.message);
  }

  // 9. Notify central_admin and branch_admin
  try {
    const Notification = require('../models/Notification');
    const itemSummary = order.orderType === 'adhoc'
      ? order.adhocDetails.itemName
      : `${order.items.length} item${order.items.length !== 1 ? 's' : ''}`;

    const message = `Order #${order.orderNumber} has been shipped. Delivery Challan ${
      challan.challanNumber} has been generated for ${itemSummary}. View the challan from the order details page.`;

    await Promise.all([
      Notification.create({
        recipientRole: 'central_admin',
        type:          'challan_generated',
        message,
        itemId:        order._id
      }),
      Notification.create({
        recipientRole: 'branch_admin',
        type:          'challan_generated',
        message,
        itemId:        order._id
      })
    ]);
  } catch (notifError) {
    console.error('Challan notification failed (non-fatal):', notifError.message);
  }

  return challan;
}

module.exports = { generateChallanForOrder };
