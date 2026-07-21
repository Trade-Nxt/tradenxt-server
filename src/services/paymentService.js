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
 * - Client payment is NOT created here — it is created once per consolidated invoice
 *   after the billing cycle closes (see createPaymentForConsolidatedInvoice).
 * - Only vendor payment records are created here.
 */
async function createPaymentRecordsOnDelivery(order) {
  try {
    const orderId = order._id;
    const customerId = order.customerId?._id || order.customerId;

    // ─── Trigger consolidated invoice payment only if cycle is closed ────────────
    const Invoice = require('../models/Invoice');
    const consolidatedInvoice = await Invoice.findOne({
      invoiceType: 'consolidated',
      orderIds: orderId,
      isVendorInvoice: { $ne: true }
    });
    // Only generate payment if the billing cycle has closed (dueDate reached)
    if (consolidatedInvoice && consolidatedInvoice.dueDate <= new Date()) {
      await createPaymentForConsolidatedInvoice(consolidatedInvoice);
    }

    // ─── Create Vendor Payment(s) (Payable) ─────────────────────────────────
    // Calculate vendor cost for vendor payment records
    const orderSubtotal = order.totals?.taxableAmount || order.totals?.subtotal || 0;
    const vendorOrders = await VendorOrder.find({ orderId: order._id, isActive: true });
    let totalVendorCost = 0;
    for (const item of (order.items || [])) {
      const product = await Product.findById(item.productId).select('pricing');
      const basePrice = product?.pricing?.basePrice || item.unitPrice;
      totalVendorCost += basePrice * item.quantity;
    }
    if (totalVendorCost > orderSubtotal) totalVendorCost = orderSubtotal;

    // For split orders, create one VendorPayment per vendor based on their assigned items
    let vendorPayment = null;

    if (vendorOrders.length > 1) {
      // Multi-vendor split: create a payment per vendor
      for (const vo of vendorOrders) {
        const existingVP = await VendorPayment.findOne({ orderId, vendorId: vo.vendorId });
        if (existingVP) continue;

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
          orderId, vendorId: vo.vendorId, vendorOrderId: vo._id,
          vendorPrice: Math.round(vendorItemCost * 100) / 100,
          platformFeePercent, platformFeeAmount, netPayable, gstOnFee,
          status: 'delivery_confirmed', settlementDate
        });
      }
    } else {
      // Single vendor
      const existingVP = await VendorPayment.findOne({ orderId });
      if (!existingVP) {
        const vendorId = order.assignedVendorId || (order.vendors?.[0]?.vendorId) || null;
        if (vendorId) {
          const platformFeePercent = DEFAULT_PLATFORM_FEE_PERCENT;
          const platformFeeAmount = Math.round(totalVendorCost * platformFeePercent / 100 * 100) / 100;
          const netPayable = Math.round((totalVendorCost - platformFeeAmount) * 100) / 100;
          const gstOnFee = Math.round(platformFeeAmount * 0.18 * 100) / 100;
          const settlementDate = new Date();
          settlementDate.setDate(settlementDate.getDate() + 3);
          const vendorOrderDoc = vendorOrders.length > 0 ? vendorOrders[0] : null;

          vendorPayment = await VendorPayment.create({
            orderId, vendorId, vendorOrderId: vendorOrderDoc?._id || null,
            vendorPrice: Math.round(totalVendorCost * 100) / 100,
            platformFeePercent, platformFeeAmount, netPayable, gstOnFee,
            status: 'delivery_confirmed', settlementDate
          });
        }
      }
    }

    console.log(`[PaymentService] Vendor payment for order ${order.orderNumber}: VendorPayment=${vendorPayment?._id || 'N/A'}`);
    return { clientPayment: null, vendorPayment };
  } catch (err) {
    console.error('[PaymentService] Failed to create payment records:', err.message);
    return null;
  }
}

/**
 * Creates one ClientPayment per consolidated invoice (idempotent).
 * Called on delivery (for Immediate terms) or by a scheduled job when dueDate arrives.
 * For Net terms, the consolidated invoice accumulates orders across the cycle;
 * the payment is created once the cycle is closed (dueDate reached).
 */
async function createPaymentForConsolidatedInvoice(consolidatedInvoice) {
  try {
    // Idempotent — skip if already exists
    const existing = await ClientPayment.findOne({ consolidatedInvoiceId: consolidatedInvoice._id });
    if (existing) return existing;

    const totals    = consolidatedInvoice.totals || {};
    const grandTotal = consolidatedInvoice.amount || totals.grandTotal || 0;
    const gstAmount  = totals.gstTotal || 0;
    const taxable    = totals.taxableAmount || totals.subtotal || 0;

    // ── Compute vendorPrice + margin from real margin engine ──────────────────
    // Walk each invoice line: vendor cost = product.basePrice * qty
    // TradeNXT price = item.taxableAmount (already the marked-up taxable)
    // margin = tradeNxtPrice - vendorCost per item
    const DEFAULT_MARGIN_PCT = 15;
    let totalVendorCost = 0;
    let marginEngineUsed = false;

    const items = consolidatedInvoice.items || [];
    if (items.length > 0) {
      const customerId = consolidatedInvoice.customerId;
      for (const item of items) {
        const productId = item.productId;
        if (!productId) continue;
        try {
          const prod = await Product.findById(productId).select('pricing').lean();
          const basePrice = prod?.pricing?.basePrice || item.unitPrice || 0;
          const vendorLineTotal = basePrice * (item.quantity || 1);
          totalVendorCost += vendorLineTotal;
          marginEngineUsed = true;
        } catch { /* skip item */ }
      }
    }

    let vendorPrice, margin;
    if (marginEngineUsed && totalVendorCost > 0) {
      vendorPrice = Math.round(totalVendorCost * 100) / 100;
      margin      = Math.round((taxable - vendorPrice) * 100) / 100;
      // Safety: if margin is negative (data issue), fall back to default
      if (margin < 0) {
        vendorPrice = Math.round(taxable * (1 - DEFAULT_MARGIN_PCT / 100) * 100) / 100;
        margin      = Math.round(taxable * (DEFAULT_MARGIN_PCT / 100) * 100) / 100;
      }
    } else {
      // No product data — fall back to flat default
      vendorPrice = Math.round(taxable * (1 - DEFAULT_MARGIN_PCT / 100) * 100) / 100;
      margin      = Math.round(taxable * (DEFAULT_MARGIN_PCT / 100) * 100) / 100;
    }

    const payment = await ClientPayment.create({
      consolidatedInvoiceId: consolidatedInvoice._id,
      orderIds: consolidatedInvoice.orderIds || [],
      customerId: consolidatedInvoice.customerId,
      branchId: consolidatedInvoice.branchId || null,
      vendorPrice,
      marginApplied: margin,
      tradeNxtPrice: taxable,
      gstAmount,
      totalDue: grandTotal,
      status: 'invoiced',
      dueDate: consolidatedInvoice.dueDate,
      notes: `Payment for consolidated invoice ${consolidatedInvoice.invoiceNumber}`
    });

    console.log(`[PaymentService] Created ClientPayment ${payment.paymentNumber} for consolidated invoice ${consolidatedInvoice.invoiceNumber}`);
    return payment;
  } catch (err) {
    console.error('[PaymentService] createPaymentForConsolidatedInvoice failed:', err.message);
    return null;
  }
}

module.exports = { createPaymentRecordsOnDelivery, createPaymentForConsolidatedInvoice };
