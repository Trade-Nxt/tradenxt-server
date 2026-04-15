const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const DeliveryChallan = require('../models/DeliveryChallan');

/**
 * Perform 3-way match: Order (PO) vs Delivery Challan (DC) vs Invoice
 * Returns match status and discrepancies
 */
async function performThreeWayMatch(invoiceId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) throw new Error('Invoice not found');

  // Get linked order
  const orderId = invoice.orderId || invoice.challans?.[0]?.orderId;
  const order = orderId ? await Order.findById(orderId) : null;

  // Get linked challan(s)
  let challans = [];
  if (invoice.challans && invoice.challans.length > 0) {
    const challanIds = invoice.challans.map(c => c.challanId);
    challans = await DeliveryChallan.find({ _id: { $in: challanIds } });
  } else if (orderId) {
    const challan = await DeliveryChallan.findOne({ orderId });
    if (challan) challans = [challan];
  }

  const discrepancies = [];

  // Build item maps for comparison
  const orderItems = buildItemMap(order?.items || [], 'order');
  const challanItems = buildChallanItemMap(challans);
  const invoiceItems = buildItemMap(invoice.items || [], 'invoice');

  // Get all unique item names
  const allItemNames = new Set([
    ...Object.keys(orderItems),
    ...Object.keys(challanItems),
    ...Object.keys(invoiceItems)
  ]);

  for (const itemName of allItemNames) {
    const oi = orderItems[itemName];
    const ci = challanItems[itemName];
    const ii = invoiceItems[itemName];

    // Check if item exists in all three
    if (!oi) {
      discrepancies.push({
        field: 'item_missing_in_order',
        itemName,
        orderValue: null,
        challanValue: ci?.quantity || null,
        invoiceValue: ii?.quantity || null,
        severity: 'warning'
      });
    }
    if (!ci) {
      discrepancies.push({
        field: 'item_missing_in_challan',
        itemName,
        orderValue: oi?.quantity || null,
        challanValue: null,
        invoiceValue: ii?.quantity || null,
        severity: 'warning'
      });
    }
    if (!ii) {
      discrepancies.push({
        field: 'item_missing_in_invoice',
        itemName,
        orderValue: oi?.quantity || null,
        challanValue: ci?.quantity || null,
        invoiceValue: null,
        severity: 'critical'
      });
      continue;
    }

    // Quantity match
    if (oi && ci && oi.quantity !== ci.quantity) {
      discrepancies.push({
        field: 'quantity_order_vs_challan',
        itemName,
        orderValue: oi.quantity,
        challanValue: ci.quantity,
        invoiceValue: ii?.quantity,
        severity: 'warning'
      });
    }
    if (ci && ii && ci.quantity !== ii.quantity) {
      discrepancies.push({
        field: 'quantity_challan_vs_invoice',
        itemName,
        orderValue: oi?.quantity,
        challanValue: ci.quantity,
        invoiceValue: ii.quantity,
        severity: 'critical'
      });
    }
    if (oi && ii && oi.quantity !== ii.quantity) {
      discrepancies.push({
        field: 'quantity_order_vs_invoice',
        itemName,
        orderValue: oi.quantity,
        challanValue: ci?.quantity,
        invoiceValue: ii.quantity,
        severity: 'critical'
      });
    }

    // Price match (order vs invoice)
    if (oi && ii && oi.unitPrice && ii.unitPrice) {
      const priceDiff = Math.abs(oi.unitPrice - ii.unitPrice);
      const pricePct = oi.unitPrice > 0 ? (priceDiff / oi.unitPrice) * 100 : 0;
      if (pricePct > 1) { // >1% difference
        discrepancies.push({
          field: 'price_mismatch',
          itemName,
          orderValue: oi.unitPrice,
          challanValue: null,
          invoiceValue: ii.unitPrice,
          severity: pricePct > 10 ? 'critical' : 'warning'
        });
      }
    }
  }

  // Total amount check
  if (order && invoice.amount) {
    const orderTotal = order.totals?.grandTotal || 0;
    const invoiceTotal = invoice.amount || 0;
    const totalDiff = Math.abs(orderTotal - invoiceTotal);
    const totalPct = orderTotal > 0 ? (totalDiff / orderTotal) * 100 : 0;
    if (totalPct > 1) {
      discrepancies.push({
        field: 'total_amount_mismatch',
        itemName: 'TOTAL',
        orderValue: orderTotal,
        challanValue: null,
        invoiceValue: invoiceTotal,
        severity: totalPct > 10 ? 'critical' : 'warning'
      });
    }
  }

  // Calculate match score
  const totalChecks = allItemNames.size * 3; // qty + price + existence per item
  const failedChecks = discrepancies.filter(d => d.severity !== 'info').length;
  const matchScore = totalChecks > 0 ? Math.round(((totalChecks - failedChecks) / totalChecks) * 100) : 100;

  // Determine status
  let status = 'matched';
  if (discrepancies.some(d => d.severity === 'critical')) status = 'mismatched';
  else if (discrepancies.length > 0) status = 'partial';

  // Update invoice
  invoice.threeWayMatch = {
    status,
    matchedAt: new Date(),
    discrepancies,
    matchScore
  };
  await invoice.save();

  return {
    invoiceId: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    status,
    matchScore,
    discrepancies,
    summary: {
      totalItems: allItemNames.size,
      totalDiscrepancies: discrepancies.length,
      critical: discrepancies.filter(d => d.severity === 'critical').length,
      warnings: discrepancies.filter(d => d.severity === 'warning').length
    }
  };
}

function buildItemMap(items, source) {
  const map = {};
  for (const item of items) {
    const name = (item.name || item.itemName || '').toLowerCase().trim();
    if (!name) continue;
    map[name] = {
      quantity: item.quantity || 0,
      unitPrice: item.unitPrice || 0,
      totalAmount: item.totalAmount || 0,
      source
    };
  }
  return map;
}

function buildChallanItemMap(challans) {
  const map = {};
  for (const challan of challans) {
    for (const item of challan.items || []) {
      const name = (item.itemName || '').toLowerCase().trim();
      if (!name) continue;
      if (map[name]) {
        map[name].quantity += item.quantity || 0;
      } else {
        map[name] = { quantity: item.quantity || 0, source: 'challan' };
      }
    }
  }
  return map;
}

module.exports = { performThreeWayMatch };
