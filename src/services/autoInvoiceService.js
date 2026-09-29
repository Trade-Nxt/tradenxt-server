const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const InvoiceSetting = require('../models/InvoiceSetting');
const Product = require('../models/Product');
const DeliveryChallan = require('../models/DeliveryChallan');
const PaymentCycle = require('../models/PaymentCycle');
const { logAudit } = require('./auditService');

const TERMS_DAYS = { 'Net 15': 15, 'Net 30': 30, 'Net 45': 45, 'Net 60': 60, 'Immediate': 0 };

async function generateInvoiceForOrder(order, generatedByUserId, asOf) {
  // Skip if single invoice already exists for this order
  const existing = await Invoice.findOne({ orderId: order._id, invoiceType: 'single' });
  if (existing) {
    console.log(`Invoice ${existing.invoiceNumber} already exists for order ${order.orderNumber}, skipping.`);
    return existing;
  }

  if (!order.populated('items.productId')) {
    await order.populate('items.productId', 'name sku pricing');
  }

  // Resolve payment terms
  let paymentTerms = 'Immediate';
  if (order.customerId) {
    const lookupId = order.branchId || order.customerId;
    let setting = await InvoiceSetting.findOne({ customerId: lookupId, isActive: true });
    if (!setting && order.branchId) {
      const branch = await Customer.findById(order.branchId).select('parentCustomerId mainAdminId');
      const parentId = branch?.parentCustomerId || branch?.mainAdminId;
      if (parentId) setting = await InvoiceSetting.findOne({ customerId: parentId, isActive: true });
    }
    if (setting) paymentTerms = setting.paymentTerms;
  }

  const cycleDays = TERMS_DAYS[paymentTerms] ?? 30;

  const customer = await Customer.findById(order.customerId)
    .select('companyName customerType parentCustomerId mainAdminId billToAddress gstin gstTradeName');
  const isBranch = customer?.customerType === 'branch';
  const hqId = isBranch ? (customer.parentCustomerId || customer.mainAdminId) : order.customerId;
  const branchId = isBranch ? order.customerId : (order.branchId || null);

  const invoiceDate = asOf ? new Date(asOf) : new Date();
  const dueDate = new Date(invoiceDate);
  dueDate.setDate(dueDate.getDate() + cycleDays);

  // Build line items
  let items = [], subtotal = 0, totalDiscount = 0, taxableAmount = 0, gstTotal = 0, grandTotal = 0;

  if (order.orderType === 'adhoc' && order.adhocDetails?.quotedPrice) {
    const ad = order.adhocDetails;
    const lineTotal = ad.quotedPrice * ad.quantity;
    items = [{
      name: ad.itemName, sku: ad.hsnCode || 'ADHOC', quantity: ad.quantity,
      unitPrice: ad.quotedPrice, discountAmount: 0, taxableAmount: lineTotal,
      gstRate: ad.gstPercentage || 0, gstAmount: ad.gstAmount || 0,
      totalAmount: ad.grandTotalWithGst || lineTotal, challanNumber: order.deliveryChallanNumber || ''
    }];
    subtotal = lineTotal; taxableAmount = lineTotal;
    gstTotal = ad.gstAmount || 0; grandTotal = ad.grandTotalWithGst || lineTotal;
  } else if (order.items?.length > 0) {
    for (const item of order.items) {
      items.push({
        productId: item.productId?._id || item.productId || null,
        name: item.name || item.productId?.name || 'Item',
        sku: item.sku || item.productId?.sku || '',
        hsnCode: item.productId?.pricing?.hsnCode || item.hsnCode || '',
        quantity: item.quantity, unitPrice: item.unitPrice,
        discountAmount: item.discountAmount || 0, taxableAmount: item.taxableAmount,
        gstRate: item.gstRate, gstAmount: item.gstAmount, totalAmount: item.totalAmount,
        challanNumber: order.deliveryChallanNumber || ''
      });
    }
    subtotal = order.totals?.subtotal || 0; totalDiscount = order.totals?.totalDiscount || 0;
    taxableAmount = order.totals?.taxableAmount || 0; gstTotal = order.totals?.gstTotal || 0;
    grandTotal = order.totals?.grandTotal || 0;
  }

  // Build billing/shipping address
  let billAddr = order.billingAddress;
  let gstin = order.branchGstin || '', gstTradeName = order.gstTradeName || '';
  if (!billAddr?.addressLine1) {
    const lookupId = order.branchId || order.customerId;
    if (lookupId) {
      const cust = await Customer.findById(lookupId).select('billToAddress gstin gstNumber gstTradeName companyName');
      if (cust?.billToAddress?.addressLine1) {
        billAddr = cust.billToAddress;
        gstin = gstin || cust.gstin || cust.gstNumber || '';
        gstTradeName = gstTradeName || cust.gstTradeName || cust.companyName || '';
      }
    }
  }

  const invoiceData = {
    invoiceType: 'single',
    orderId: order._id,
    customerId: order.customerId,
    branchId: order.branchId || null,
    invoiceDate, dueDate,
    amount: grandTotal, paymentTerms,
    items, totals: { subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal },
    generatedBy: generatedByUserId,
    status: 'sent',
    deliveryChallanNumber: order.deliveryChallanNumber || null,
    notes: `Invoice for order ${order.orderNumber}`
  };

  if (billAddr?.addressLine1) {
    invoiceData.billingAddress = {
      branchName: customer?.companyName || '',
      addressLine1: billAddr.addressLine1 || '', addressLine2: billAddr.addressLine2 || '',
      city: billAddr.city || '', state: billAddr.state || '',
      pincode: billAddr.pincode || '', country: billAddr.country || 'India',
      gstin, gstTradeName
    };
  }
  if (order.shippingAddress?.addressLine1) {
    invoiceData.shippingAddress = {
      addressLine1: order.shippingAddress.addressLine1 || '', addressLine2: order.shippingAddress.addressLine2 || '',
      city: order.shippingAddress.city || '', state: order.shippingAddress.state || '',
      pincode: order.shippingAddress.pincode || '', country: order.shippingAddress.country || 'India'
    };
  }

  const resolvedVendorId = order.assignedVendorId || (order.vendors?.length > 0 ? order.vendors[0].vendorId : null);
  const invoice = new Invoice(invoiceData);
  if (resolvedVendorId) invoice.vendorId = resolvedVendorId;
  await invoice.save();

  // Update order
  order.invoiceId = invoice._id;
  order.invoiceStatus = 'generated';
  await order.save({ validateModifiedOnly: true });

  // Update delivery challan
  await DeliveryChallan.findOneAndUpdate(
    { orderId: order._id, status: 'generated' },
    { invoiceStatus: 'invoiced', invoiceId: invoice._id, invoicedAt: new Date() }
  );

  console.log(`Auto-generated single invoice ${invoice.invoiceNumber} for order ${order.orderNumber}`);

  // Audit: invoice generated
  const invoiceCustomerId = order.customerId?._id || order.customerId;
  if (invoiceCustomerId) {
    logAudit({
      customerId: invoiceCustomerId,
      branchId: order.branchId || null,
      actor: { id: generatedByUserId?.toString(), name: 'System', role: 'system' },
      category: 'invoice',
      action: 'invoice.generated',
      description: `Invoice ${invoice.invoiceNumber} generated for order ${order.orderNumber} — ₹${grandTotal.toLocaleString()}`,
      entityType: 'invoice',
      entityId: invoice._id,
      entityRef: invoice.invoiceNumber,
      metadata: { orderNumber: order.orderNumber, grandTotal, paymentTerms }
    });
  }

  // Immediate terms: each order is its own closed cycle — always a fresh consolidated invoice.
  // Net terms: find the open cycle for this billing entity and merge into it.
  // In both cases, after the consolidated invoice is upserted, sync the single invoice's
  // dueDate to exactly match the consolidated invoice's dueDate.
  if (paymentTerms === 'Immediate') {
    await createImmediateConsolidatedInvoice({ invoice, order, items, subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal, cycleDays, paymentTerms, hqId, branchId, customer, generatedByUserId, asOf });
  } else {
    await upsertConsolidatedInvoice({ invoice, order, items, subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal, cycleDays, paymentTerms, hqId, branchId, customer, generatedByUserId, asOf });
  }

  return invoice;
}

/**
 * Immediate terms: always create a fresh consolidated invoice per order.
 * dueDate = invoiceDate (cycle closes instantly), payment triggers immediately.
 */
async function createImmediateConsolidatedInvoice({ invoice, order, items, subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal, cycleDays, paymentTerms, hqId, branchId, customer, generatedByUserId, asOf }) {
  try {
    const billingEntity = branchId
      ? await Customer.findById(branchId).select('companyName gstin gstNumber gstTradeName billToAddress')
      : customer;

    const invoiceDate = asOf ? new Date(asOf) : new Date();
    const dueDate = new Date(invoiceDate); // cycleDays = 0, due immediately

    const consolidatedData = {
      invoiceType: 'consolidated',
      customerId: hqId,
      branchId: branchId || null,
      orderIds: [order._id],
      invoiceDate, dueDate,
      amount: grandTotal, paymentTerms,
      items,
      totals: { subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal },
      billingPeriod: { startDate: invoiceDate, endDate: dueDate },
      generatedBy: generatedByUserId,
      status: 'sent',
      notes: `Consolidated invoice · 1 order (immediate)`
    };

    if (billingEntity?.billToAddress?.addressLine1) {
      consolidatedData.billingAddress = {
        branchName:   billingEntity.companyName || '',
        addressLine1: billingEntity.billToAddress.addressLine1 || '',
        addressLine2: billingEntity.billToAddress.addressLine2 || '',
        city:         billingEntity.billToAddress.city         || '',
        state:        billingEntity.billToAddress.state        || '',
        pincode:      billingEntity.billToAddress.pincode      || '',
        country:      billingEntity.billToAddress.country      || 'India',
        gstin:        billingEntity.gstin || billingEntity.gstNumber || '',
        gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
      };
    }

    const consolidated = new Invoice(consolidatedData);
    await consolidated.save();

    // Mark for Zoho nightly sync
    await Invoice.updateOne({ _id: consolidated._id }, { zohoSyncStatus: 'pending' });

    // Sync single invoice dueDate to match consolidated (both are delivery date for Immediate)
    await Invoice.updateOne({ _id: invoice._id }, { dueDate: consolidated.dueDate });

    // Audit: consolidated invoice created
    logAudit({
      customerId: hqId,
      branchId: branchId || null,
      actor: { id: generatedByUserId?.toString(), name: 'System', role: 'system' },
      category: 'invoice',
      action: 'invoice.consolidated',
      description: `Consolidated invoice ${consolidated.invoiceNumber} created for 1 order — ₹${grandTotal.toLocaleString()} (immediate)`,
      entityType: 'invoice',
      entityId: consolidated._id,
      entityRef: consolidated.invoiceNumber,
      metadata: { orderNumber: order.orderNumber, grandTotal, paymentTerms }
    });

    // Trigger payment immediately since dueDate <= now
    try {
      const { createPaymentForConsolidatedInvoice } = require('./paymentService');
      await createPaymentForConsolidatedInvoice(consolidated);
    } catch (e) {
      console.error('Immediate payment creation failed (non-fatal):', e.message);
    }

    console.log(`Created immediate consolidated invoice ${consolidated.invoiceNumber} for order ${order.orderNumber}`);
  } catch (err) {
    console.error('Immediate consolidated invoice creation failed (non-fatal):', err.message);
  }
}

/**
 * Find the open consolidated invoice grouped by GSTIN and add the order to it.
 * If none exists, create a new one.
 *
 * Grouping key: GSTIN of the billing entity (branch or HQ).
 * - Branch orders → use branch's GSTIN + branchId
 * - HQ orders     → use HQ's GSTIN, branchId = null
 * - Two branches sharing the same GSTIN → same consolidated invoice
 */
async function upsertConsolidatedInvoice({ invoice, order, items, subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal, cycleDays, paymentTerms, hqId, branchId, customer, generatedByUserId, asOf }) {
  try {
    // Resolve the billing entity: branch (if order has branchId) or HQ
    const billingEntity = branchId
      ? await Customer.findById(branchId).select('companyName gstin gstNumber gstTradeName billToAddress customerType')
      : customer;

    const gstin = billingEntity?.gstin || billingEntity?.gstNumber || null;

    // Find an open consolidated invoice whose cycle hasn't expired yet.
    // "Expired" means dueDate has passed — that cycle is closed, start a new one.
    const now = asOf ? new Date(asOf) : new Date();
    const filter = {
      invoiceType: 'consolidated',
      customerId: hqId,
      paymentTerms,           // never merge Immediate into a Net cycle or vice versa
      status: { $in: ['draft', 'sent'] },
      dueDate: { $gte: now }  // cycle still open (gte so same-day due dates are included)
    };

    if (gstin) {
      filter['billingAddress.gstin'] = gstin;
    } else {
      filter.branchId = branchId || null;
    }

    const existing = await Invoice.findOne(filter).sort({ createdAt: -1 });

    if (existing) {
      // Guard: don't add the same order twice (idempotency)
      const alreadyLinked = existing.orderIds.some(id => id.toString() === order._id.toString());
      if (!alreadyLinked) {
        existing.items.push(...items);
        existing.orderIds.push(order._id);
        existing.amount = (existing.amount || 0) + grandTotal;
        existing.totals = {
          subtotal:      (existing.totals?.subtotal      || 0) + subtotal,
          totalDiscount: (existing.totals?.totalDiscount || 0) + totalDiscount,
          taxableAmount: (existing.totals?.taxableAmount || 0) + taxableAmount,
          gstTotal:      (existing.totals?.gstTotal      || 0) + gstTotal,
          grandTotal:    (existing.totals?.grandTotal    || 0) + grandTotal
        };
        existing.notes = `Consolidated invoice · ${existing.orderIds.length} orders`;
        await existing.save();

        // Audit: order added to existing consolidated invoice
        logAudit({
          customerId: hqId,
          branchId: branchId || null,
          actor: { id: generatedByUserId?.toString(), name: 'System', role: 'system' },
          category: 'invoice',
          action: 'invoice.consolidated',
          description: `Order ${order.orderNumber} added to consolidated invoice ${existing.invoiceNumber} — new total ₹${existing.amount.toLocaleString()} (${existing.orderIds.length} orders)`,
          entityType: 'invoice',
          entityId: existing._id,
          entityRef: existing.invoiceNumber,
          metadata: { orderNumber: order.orderNumber, grandTotal, runningTotal: existing.amount, orderCount: existing.orderIds.length, paymentTerms }
        });
      }

      // Always sync single invoice dueDate to the consolidated cycle's dueDate
      await Invoice.updateOne({ _id: invoice._id }, { dueDate: existing.dueDate });

      // If the cycle's dueDate has already passed, trigger payment creation immediately
      if (existing.dueDate <= new Date()) {
        try {
          const { createPaymentForConsolidatedInvoice } = require('./paymentService');
          await createPaymentForConsolidatedInvoice(existing);
        } catch (e) {
          console.error('Payment creation on expired cycle update failed (non-fatal):', e.message);
        }
      }
      console.log(`Updated consolidated invoice ${existing.invoiceNumber} with order ${order.orderNumber} (GSTIN: ${gstin || 'none'})`);
    } else {
      const invoiceDate = asOf ? new Date(asOf) : new Date();
      const dueDate = new Date(invoiceDate);
      dueDate.setDate(dueDate.getDate() + cycleDays);

      const consolidatedData = {
        invoiceType: 'consolidated',
        customerId: hqId,
        branchId: branchId || null,
        orderIds: [order._id],
        invoiceDate, dueDate,
        amount: grandTotal, paymentTerms,
        items,
        totals: { subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal },
        billingPeriod: { startDate: invoiceDate, endDate: dueDate },
        generatedBy: generatedByUserId,
        status: 'sent',
        notes: `Consolidated invoice · 1 order`
      };

      // Billing address from the branch or HQ — GSTIN is the grouping anchor
      const addrSource = billingEntity;
      if (addrSource?.billToAddress?.addressLine1) {
        consolidatedData.billingAddress = {
          branchName:   addrSource.companyName || '',
          addressLine1: addrSource.billToAddress.addressLine1 || '',
          addressLine2: addrSource.billToAddress.addressLine2 || '',
          city:         addrSource.billToAddress.city         || '',
          state:        addrSource.billToAddress.state        || '',
          pincode:      addrSource.billToAddress.pincode      || '',
          country:      addrSource.billToAddress.country      || 'India',
          gstin:        addrSource.gstin || addrSource.gstNumber || '',
          gstTradeName: addrSource.gstTradeName || addrSource.companyName || ''
        };
      }

      const consolidated = new Invoice(consolidatedData);
      await consolidated.save();

      // Mark for Zoho nightly sync
      await Invoice.updateOne({ _id: consolidated._id }, { zohoSyncStatus: 'pending' });

      // Sync single invoice dueDate to match this new consolidated cycle's dueDate
      await Invoice.updateOne({ _id: invoice._id }, { dueDate: consolidated.dueDate });

      // Audit: new consolidated invoice created
      logAudit({
        customerId: hqId,
        branchId: branchId || null,
        actor: { id: generatedByUserId?.toString(), name: 'System', role: 'system' },
        category: 'invoice',
        action: 'invoice.consolidated',
        description: `Consolidated invoice ${consolidated.invoiceNumber} created for order ${order.orderNumber} — ₹${grandTotal.toLocaleString()} (${paymentTerms}, due ${consolidated.dueDate?.toLocaleDateString('en-IN')})`,
        entityType: 'invoice',
        entityId: consolidated._id,
        entityRef: consolidated.invoiceNumber,
        metadata: { orderNumber: order.orderNumber, grandTotal, paymentTerms, dueDate: consolidated.dueDate }
      });

      console.log(`Created consolidated invoice ${consolidated.invoiceNumber} for order ${order.orderNumber} (GSTIN: ${gstin || 'none'})`);
    }
  } catch (err) {
    console.error('Consolidated invoice upsert failed (non-fatal):', err.message);
  }
}

/**
 * Force-close open consolidated invoices for exactly the billing entity whose setting changed.
 *
 * Isolation rules:
 * - Branch setting changed  → close only invoices where branchId = that branch (HQ invoices and other branches untouched)
 * - HQ setting changed      → close only invoices where branchId = null (branch-level invoices untouched)
 *
 * PaymentCycle uses customerId = hqId always, so we additionally filter by the
 * invoices we just closed to avoid touching cycles that belong to other branches.
 */
async function forceCloseOpenInvoices(customerId) {
  const { createPaymentForConsolidatedInvoice } = require('./paymentService');

  const cust = await Customer.findById(customerId).select('customerType parentCustomerId mainAdminId');
  const isBranch = cust?.customerType === 'branch';
  const hqId = isBranch
    ? (cust.parentCustomerId || cust.mainAdminId || customerId)
    : customerId;

  // Single timestamp used consistently across the entire function
  const now = new Date();
  const CLOSURE_REASON = 'Force closed due to invoice setting change';

  // Scope the invoice query to exactly this billing entity:
  // - branch setting changed → branchId = that branch's id
  // - HQ setting changed     → branchId = null (HQ-level invoices only)
  const openInvoices = await Invoice.find({
    invoiceType: 'consolidated',
    customerId: hqId,
    branchId: isBranch ? customerId : null,
    status: { $in: ['draft', 'sent'] },
    dueDate: { $gt: now }
  });

  for (const invoice of openInvoices) {
    invoice.dueDate = now;
    invoice.billingPeriod = { ...invoice.billingPeriod?.toObject?.() || invoice.billingPeriod || {}, endDate: now };
    invoice.forceClosedDueToSettingChange = true;
    invoice.closureReason = CLOSURE_REASON;
    invoice.notes = `${invoice.notes ? invoice.notes + ' | ' : ''}${CLOSURE_REASON}`;
    await invoice.save();

    // Also update dueDate on all single invoices that belong to this consolidated invoice
    // so their "in Xd" display reflects the force-closure immediately
    if (invoice.orderIds?.length > 0) {
      await Invoice.updateMany(
        { invoiceType: 'single', orderId: { $in: invoice.orderIds }, dueDate: { $gt: now } },
        { dueDate: now }
      );
    }

    try {
      await createPaymentForConsolidatedInvoice(invoice);
    } catch (e) {
      console.error(`[ForceClose] Payment creation failed for invoice ${invoice.invoiceNumber} (non-fatal):`, e.message);
    }

    console.log(`[ForceClose] Closed consolidated invoice ${invoice.invoiceNumber} for ${isBranch ? `branch ${customerId}` : `HQ ${hqId}`}`);
  }

  // Early-return if nothing was closed — avoids accidentally closing all HQ cycles
  if (openInvoices.length === 0) return { invoicesClosed: 0, cyclesClosed: 0 };

  // PaymentCycle.customerId is always the HQ id.
  // Scope to only the cycles that contain the invoices we just closed,
  // so other branches' cycles under the same HQ are not touched.
  const closedInvoiceIds = openInvoices.map(inv => inv._id);
  const openCycles = await PaymentCycle.find({
    customerId: hqId,
    status: 'open',
    invoices: { $in: closedInvoiceIds }
  });

  for (const cycle of openCycles) {
    cycle.cycleEnd = now;
    cycle.dueDate = now;
    cycle.status = 'due';
    await cycle.save();
    console.log(`[ForceClose] Closed payment cycle ${cycle._id} for ${isBranch ? `branch ${customerId}` : `HQ ${hqId}`}`);
  }

  return { invoicesClosed: openInvoices.length, cyclesClosed: openCycles.length };
}

module.exports = { generateInvoiceForOrder, forceCloseOpenInvoices };
