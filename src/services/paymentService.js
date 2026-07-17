const ClientPayment = require('../models/ClientPayment');
const VendorPayment = require('../models/VendorPayment');
const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
const ClientMarginProfile = require('../models/ClientMarginProfile');
const Order = require('../models/Order');
const VendorOrder = require('../models/VendorOrder');
const Product = require('../models/Product');

// Default platform fee for vendors (can be made configurable per-vendor later)
const DEFAULT_PLATFORM_FEE_PERCENT = 3;

/**
 * Called when an order is delivered.
 * Creates:
 *  1. ClientPayment record (client owes TradeNXT the TradeNXT Price)
 *  2. VendorPayment record (TradeNXT owes vendor their quoted price minus platform fee)
 */
async function createPaymentRecordsOnDelivery(order) {
  try {
    // Skip if payment records already exist for this order
    const existingClient = await ClientPayment.findOne({ orderId: order._id });
    if (existingClient) return { clientPayment: existingClient, vendorPayment: null };

    const orderId = order._id;
    const customerId = order.customerId?._id || order.customerId;

    // Calculate totals
    const orderTotal = order.totals?.grandTotal || 0;
    const orderSubtotal = order.totals?.taxableAmount || order.totals?.subtotal || 0;
    const gstAmount = order.totals?.gstTotal || 0;

    // ─── Calculate margin ─────────────────────────────────────────────────
    // The order's unitPrice IS the TradeNXT Price (already includes margin from catalog/rate cards)
    // We need to back-calculate what the vendor price was to determine the margin earned
    let totalVendorCost = 0;
    let totalMarginAmount = 0;

    // Check if there are vendor orders to get the actual vendor pricing
    const vendorOrders = await VendorOrder.find({ orderId: order._id, isActive: true });

    if (vendorOrders.length > 0) {
      // Vendor orders exist but their totalAmount mirrors the client price (includes margin).
      // Use product base prices as the actual vendor cost.
      for (const item of (order.items || [])) {
        const product = await Product.findById(item.productId).select('pricing');
        const basePrice = product?.pricing?.basePrice || item.unitPrice;
        totalVendorCost += basePrice * item.quantity;
      }
      totalMarginAmount = orderSubtotal - totalVendorCost;
    } else {
      // Use product base prices as vendor cost (margin = tradeNxtPrice - basePrice)
      for (const item of (order.items || [])) {
        const product = await Product.findById(item.productId).select('pricing');
        if (!product) {
          totalVendorCost += item.taxableAmount || (item.unitPrice * item.quantity);
          continue;
        }
        const basePrice = product.pricing?.basePrice || item.unitPrice;
        totalVendorCost += basePrice * item.quantity;
      }
      totalMarginAmount = orderSubtotal - totalVendorCost;
    }

    // Ensure margin is not negative
    if (totalMarginAmount < 0) totalMarginAmount = 0;
    if (totalVendorCost > orderSubtotal) totalVendorCost = orderSubtotal;

    // ─── Create Client Payment (Receivable) ───────────────────────────────
    // Due date: 30 days from delivery by default (can be overridden by invoice settings)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 30);

    const clientPayment = await ClientPayment.create({
      orderId,
      customerId,
      invoiceId: order.invoiceId || null,
      vendorPrice: Math.round(totalVendorCost * 100) / 100,
      marginApplied: Math.round(totalMarginAmount * 100) / 100,
      tradeNxtPrice: orderSubtotal,
      gstAmount,
      totalDue: orderTotal,
      status: order.invoiceId ? 'invoiced' : 'pending',
      dueDate
    });

    // ─── Create Vendor Payment(s) (Payable) ─────────────────────────────────
    // For split orders, create one VendorPayment per vendor based on their assigned items
    let vendorPayment = null;
    const vendorOrders2 = await VendorOrder.find({ orderId: order._id, isActive: true });

    if (vendorOrders2.length > 1) {
      // Multi-vendor split: create a payment per vendor
      for (const vo of vendorOrders2) {
        const existingVP = await VendorPayment.findOne({ orderId, vendorId: vo.vendorId });
        if (existingVP) continue;

        // Calculate vendor cost for this vendor's items
        let vendorItemCost = 0;
        for (const voItem of (vo.items || [])) {
          const prod = await Product.findById(voItem.productId).select('pricing');
          const base = prod?.pricing?.basePrice || voItem.unitPrice;
          vendorItemCost += base * voItem.quantity;
        }

        const platformFeePercent = DEFAULT_PLATFORM_FEE_PERCENT;
        const platformFeeAmount = Math.round(vendorItemCost * platformFeePercent / 100 * 100) / 100;
        const netPayable = Math.round((vendorItemCost - platformFeeAmount) * 100) / 100;
        const gstOnFee = Math.round(platformFeeAmount * 0.18 * 100) / 100;

        const settlementDate = new Date();
        settlementDate.setDate(settlementDate.getDate() + 3);

        await VendorPayment.create({
          orderId,
          vendorId: vo.vendorId,
          vendorOrderId: vo._id,
          vendorPrice: Math.round(vendorItemCost * 100) / 100,
          platformFeePercent,
          platformFeeAmount,
          netPayable,
          gstOnFee,
          status: 'delivery_confirmed',
          settlementDate
        });
      }
    } else {
      // Single vendor
      const vendorId = order.assignedVendorId || (order.vendors?.[0]?.vendorId) || null;

      if (vendorId) {
        const platformFeePercent = DEFAULT_PLATFORM_FEE_PERCENT;
        const platformFeeAmount = Math.round(totalVendorCost * platformFeePercent / 100 * 100) / 100;
        const netPayable = Math.round((totalVendorCost - platformFeeAmount) * 100) / 100;
        const gstOnFee = Math.round(platformFeeAmount * 0.18 * 100) / 100;

        const settlementDate = new Date();
        settlementDate.setDate(settlementDate.getDate() + 3);

        const vendorOrderDoc = vendorOrders2.length > 0 ? vendorOrders2[0] : null;

        vendorPayment = await VendorPayment.create({
          orderId,
          vendorId,
          vendorOrderId: vendorOrderDoc?._id || null,
          vendorPrice: Math.round(totalVendorCost * 100) / 100,
          platformFeePercent,
          platformFeeAmount,
          netPayable,
          gstOnFee,
          status: 'delivery_confirmed',
          settlementDate
        });
      }
    }

    console.log(`[PaymentService] Created payment records for order ${order.orderNumber}: ClientPayment=${clientPayment._id}, VendorPayment=${vendorPayment?._id || 'N/A'}`);

    return { clientPayment, vendorPayment };
  } catch (err) {
    console.error('[PaymentService] Failed to create payment records:', err.message);
    return null;
  }
}

/**
 * Update ClientPayment when invoice is generated (link invoice + set status)
 */
async function linkInvoiceToPayment(orderId, invoiceId) {
  try {
    const payment = await ClientPayment.findOne({ orderId });
    if (payment && !payment.invoiceId) {
      payment.invoiceId = invoiceId;
      if (payment.status === 'pending') payment.status = 'invoiced';
      await payment.save();
    }
  } catch (err) {
    console.error('[PaymentService] linkInvoiceToPayment failed:', err.message);
  }
}

module.exports = { createPaymentRecordsOnDelivery, linkInvoiceToPayment };
