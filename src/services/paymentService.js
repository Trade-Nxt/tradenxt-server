const ClientPayment = require('../models/ClientPayment');
const VendorPayment = require('../models/VendorPayment');
const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
const ClientMarginProfile = require('../models/ClientMarginProfile');
const Order = require('../models/Order');
const VendorOrder = require('../models/VendorOrder');
const Product = require('../models/Product');
const Invoice = require('../models/Invoice');
const VendorRateCard = require('../models/VendorRateCard');
const VendorRateContract = require('../models/VendorRateContract');
const { logAudit } = require('./auditService');

// Default platform fee for vendors (can be made configurable per-vendor later)
const DEFAULT_PLATFORM_FEE_PERCENT = 3;

/**
 * Get the negotiated vendor price for an item.
 * Priority: VendorRateContract > VendorRateCard > product.basePrice
 */
async function getVendorItemPrice(vendorId, productId, fallbackUnitPrice) {
  try {
    // Try rate contract first
    const contract = await VendorRateContract.getActiveContract(vendorId, productId);
    if (contract) {
      const locked = contract.getLockedPrice(productId);
      if (locked?.price) return locked.price;
    }
    // Try rate card
    const rateCard = await VendorRateCard.getActiveRateCard(vendorId, productId);
    if (rateCard) return rateCard.basePrice;
  } catch { /* fall through */ }
  // Fall back to product base price
  try {
    const product = await Product.findById(productId).select('pricing').lean();
    return product?.pricing?.basePrice || fallbackUnitPrice;
  } catch {
    return fallbackUnitPrice;
  }
}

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
    const singleVendorId = order.assignedVendorId || (order.vendors?.[0]?.vendorId) || null;
    let totalVendorCost = 0;
    for (const item of (order.items || [])) {
      const pid = item.productId?._id || item.productId;
      const price = await getVendorItemPrice(singleVendorId, pid, item.unitPrice);
      totalVendorCost += price * item.quantity;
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
          const pid = voItem.productId?._id || voItem.productId;
          const price = await getVendorItemPrice(vo.vendorId, pid, voItem.unitPrice);
          vendorItemCost += price * voItem.quantity;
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
        const vendorId = singleVendorId;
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

    // ── Compute vendorPrice from vendor rate card / contract ────────────────
    // vendorPrice = what TradeNXT pays the vendor (from vendor rate card/contract)
    // tradeNxtPrice = what the client pays TradeNXT (from order item.unitPrice = client rate card price)
    // margin = tradeNxtPrice - vendorPrice
    const DEFAULT_MARGIN_PCT = 15;
    let totalVendorCost = 0;
    let vendorCostResolved = false;

    // Resolve the vendor for this invoice's orders
    const orderIds = consolidatedInvoice.orderIds || [];
    let resolvedVendorId = null;
    if (orderIds.length > 0) {
      try {
        const firstOrder = await Order.findById(orderIds[0]).select('assignedVendorId vendors').lean();
        resolvedVendorId = firstOrder?.assignedVendorId || firstOrder?.vendors?.[0]?.vendorId || null;
      } catch { /* ignore */ }
    }

    const items = consolidatedInvoice.items || [];
    if (items.length > 0) {
      for (const item of items) {
        const productId = item.productId;
        if (!productId) continue;
        try {
          const vendorPrice = await getVendorItemPrice(resolvedVendorId, productId, item.unitPrice || 0);
          totalVendorCost += vendorPrice * (item.quantity || 1);
          vendorCostResolved = true;
        } catch { /* skip item */ }
      }
    }

    let vendorPrice, margin;
    if (vendorCostResolved && totalVendorCost > 0) {
      vendorPrice = Math.round(totalVendorCost * 100) / 100;
      margin      = Math.round((taxable - vendorPrice) * 100) / 100;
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

    // Audit: payment generated
    if (payment.customerId) {
      logAudit({
        customerId: payment.customerId,
        branchId: payment.branchId || null,
        actor: { id: 'system', name: 'System', role: 'system' },
        category: 'payment',
        action: 'payment.generated',
        description: `Payment ${payment.paymentNumber} generated for invoice ${consolidatedInvoice.invoiceNumber} — ₹${grandTotal.toLocaleString()} due ${consolidatedInvoice.dueDate?.toLocaleDateString('en-IN')}`,
        entityType: 'payment',
        entityId: payment._id,
        entityRef: payment.paymentNumber,
        metadata: { invoiceNumber: consolidatedInvoice.invoiceNumber, totalDue: grandTotal, dueDate: consolidatedInvoice.dueDate }
      });
    }

    return payment;
  } catch (err) {
    console.error('[PaymentService] createPaymentForConsolidatedInvoice failed:', err.message);
    return null;
  }
}

module.exports = { createPaymentRecordsOnDelivery, createPaymentForConsolidatedInvoice };
