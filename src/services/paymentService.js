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
      // Use actual vendor order amounts
      totalVendorCost = vendorOrders.reduce((sum, vo) => sum + (vo.totalAmount || 0), 0);
      totalMarginAmount = orderSubtotal - totalVendorCost;
    } else {
      // Estimate: use category margins to back-calculate
      // For each item, check if there's a margin config and estimate vendor cost
      for (const item of (order.items || [])) {
        const product = await Product.findById(item.productId).select('categoryId pricing');
        if (!product) {
          totalVendorCost += item.taxableAmount || (item.unitPrice * item.quantity);
          continue;
        }

        const categoryId = product.categoryId;
        let marginPercent = 0;

        // Check item override first
        const itemOverride = await ItemMarginOverride.findOne({ productId: item.productId, isActive: true });
        if (itemOverride) {
          marginPercent = itemOverride.overrideMargin;
        } else {
          // Check category margin
          const catMargin = await CategoryMargin.findOne({ categoryId, isActive: true });
          if (catMargin) {
            marginPercent = catMargin.marginDefault;
          }
        }

        // Check client adjustment
        if (customerId) {
          const clientProfile = await ClientMarginProfile.findOne({ customerId, isActive: true });
          if (clientProfile) {
            const applies = clientProfile.categories.length === 0 ||
              clientProfile.categories.some(c => c.toString() === categoryId?.toString());
            if (applies) {
              marginPercent = marginPercent + clientProfile.marginAdjustment;
              if (marginPercent < 0) marginPercent = 0;
            }
          }
        }

        // Back-calculate: tradeNxtPrice = vendorPrice * (1 + margin/100)
        // So vendorPrice = tradeNxtPrice / (1 + margin/100)
        const itemTotal = item.taxableAmount || (item.unitPrice * item.quantity);
        const estimatedVendorCost = marginPercent > 0
          ? itemTotal / (1 + marginPercent / 100)
          : itemTotal;

        totalVendorCost += estimatedVendorCost;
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

    // ─── Create Vendor Payment (Payable) ──────────────────────────────────
    let vendorPayment = null;
    const vendorId = order.assignedVendorId || (order.vendors?.[0]?.vendorId) || null;

    if (vendorId) {
      const platformFeePercent = DEFAULT_PLATFORM_FEE_PERCENT;
      const platformFeeAmount = Math.round(totalVendorCost * platformFeePercent / 100 * 100) / 100;
      const netPayable = Math.round((totalVendorCost - platformFeeAmount) * 100) / 100;
      const gstOnFee = Math.round(platformFeeAmount * 0.18 * 100) / 100; // 18% GST on service fee

      // Settlement in 3 business days from delivery
      const settlementDate = new Date();
      settlementDate.setDate(settlementDate.getDate() + 3);

      const vendorOrderDoc = vendorOrders.length > 0 ? vendorOrders[0] : null;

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
