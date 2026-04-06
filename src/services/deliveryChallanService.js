const DeliveryChallan = require('../models/DeliveryChallan');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const { formatPlaceOfSupply } = require('../utils/gstStateCodes');

async function generateChallanForOrder(order, generatedByUserId) {
  // 1. Check if challan already exists
  const existing = await DeliveryChallan.findOne({ orderId: order._id });
  if (existing) {
    console.log(`Challan already exists for order ${order._id}: ${existing.challanNumber}`);
    return existing;
  }

  // 2. Fetch branch for name
  const branch = await Customer.findById(order.branchId).select('name gstTradeName companyName');

  // 3. Build deliverTo from order snapshot
  const deliverTo = {
    branchName:   branch?.gstTradeName || branch?.name || branch?.companyName || 'N/A',
    addressLine1: order.shippingAddress?.addressLine1 || '',
    addressLine2: order.shippingAddress?.addressLine2 || '',
    city:         order.shippingAddress?.city         || '',
    state:        order.shippingAddress?.state        || '',
    pincode:      order.shippingAddress?.pincode      || '',
    country:      order.shippingAddress?.country      || 'India',
    gstin:        order.branchGstin  || '',
    gstTradeName: order.gstTradeName || ''
  };

  // 4. Build placeOfSupply
  const placeOfSupply = formatPlaceOfSupply(order.branchGstin, order.shippingAddress?.state);

  // 5. Build items array
  let items = [];

  if (order.orderType === 'catalogue') {
    await order.populate('items.productId', 'name description hsnCode unit');
    items = order.items.map((item, index) => ({
      srNo:        index + 1,
      itemName:    item.productId?.name || item.name || 'Item',
      description: item.productId?.description || '',
      hsnCode:     item.hsnCode || item.productId?.hsnCode || '',
      quantity:    item.quantity,
      unit:        item.unit || item.productId?.unit || 'pcs'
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
