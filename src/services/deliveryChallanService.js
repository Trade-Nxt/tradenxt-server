const path = require('path');
const DeliveryChallan = require('../models/DeliveryChallan');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const { formatPlaceOfSupply } = require('../utils/gstStateCodes');
const PDFDocument = require('pdfkit');
const { sendEmail } = require('./emailService');
const { resolveOrderNotificationRecipients } = require('./orderNotificationService');
const { buildDispatchedChallanEmailHtml } = require('../utils/orderEmailTemplates');
const { logger } = require('../middleware/errorHandler');

async function generateChallanForOrder(order, generatedByUserId) {
  // 1. Idempotency — return existing challan without re-notifying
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

  // 3. Build deliverTo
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

  // 7. Create challan document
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

  // 9. Notify central_admin, branch_admin + order placer (in-app)
  try {
    const Notification = require('../models/Notification');
    const itemSummary = order.orderType === 'adhoc'
      ? order.adhocDetails.itemName
      : `${order.items.length} item${order.items.length !== 1 ? 's' : ''}`;

    const adminMessage = `Order #${order.orderNumber} has been shipped. Delivery Challan ${
      challan.challanNumber} has been generated for ${itemSummary}. View the challan from the order details page.`;

    const clientMessage = `Your order #${order.orderNumber} has been dispatched. Delivery Challan ${
      challan.challanNumber} is ready. The PDF is attached to your dispatch email.`;

    await Promise.all([
      Notification.create({ recipientRole: 'central_admin', type: 'challan_generated', message: adminMessage, itemId: order._id }),
      Notification.create({ recipientRole: 'branch_admin',  type: 'challan_generated', message: adminMessage, itemId: order._id }),
      order.placedBy
        ? Notification.create({ recipientId: order.placedBy, type: 'challan_dispatched', message: clientMessage, itemId: order._id })
        : Promise.resolve()
    ]);
  } catch (notifError) {
    console.error('Challan notification failed (non-fatal):', notifError.message);
  }

  // 10. Email client with PDF attachment — non-fatal
  try {
    const { to, cc } = await resolveOrderNotificationRecipients(order);
    if (to) {
      let attachments;
      try {
        const pdfBuffer = await generateChallanPdf(challan);
        attachments = [{
          filename: `${challan.challanNumber}.pdf`,
          content:  pdfBuffer,
          contentType: 'application/pdf'
        }];
      } catch (pdfErr) {
        logger.error('[deliveryChallanService] PDF generation failed (email will send without attachment)', { orderId: order._id, error: pdfErr.message });
      }
      await sendEmail(
        to,
        `Your Order Has Been Dispatched — ${order.orderNumber} | Challan ${challan.challanNumber}`,
        buildDispatchedChallanEmailHtml(order, challan),
        null,
        cc,
        attachments,
        process.env.SMTP_REPLY_TO
      );
    } else {
      logger.warn('[deliveryChallanService] Dispatch email skipped — no recipient resolved', { orderId: order._id });
    }
  } catch (emailErr) {
    logger.error('[deliveryChallanService] Dispatch email failed (non-fatal)', { orderId: order._id, error: emailErr.message });
  }

  return challan;
}

/**
 * Generate a PDF buffer for a DeliveryChallan document.
 * Returns a Buffer — caller decides whether to stream or attach.
 */
async function generateChallanPdf(challan) {
  // Fetch Order, Invoice, and ChallanBrandingProfile in one round-trip.
  // Order → customerId is the direct link on the Order document.
  const Invoice = require('../models/Invoice');
  const ChallanBrandingProfile = require('../models/ChallanBrandingProfile');

  const [linkedOrder, linkedInvoice] = await Promise.all([
    challan.orderId
      ? Order.findById(challan.orderId).select('orderNumber customerId branchId deliveryRecipientName').lean()
      : Promise.resolve(null),
    challan.invoiceId
      ? Invoice.findById(challan.invoiceId).select('invoiceNumber').lean()
      : Promise.resolve(null)
  ]);

  const orderRef     = linkedOrder?.orderNumber  || '—';
  const invoiceLabel = linkedInvoice?.invoiceNumber || '—';

  // Resolve the customer ID: Order.customerId is the main-admin customer;
  // branchId is the branch. Branding is configured per main-admin customer,
  // so prefer customerId, fall back to branchId.
  const resolvedCustomerId = linkedOrder?.customerId || linkedOrder?.branchId || null;
  const brandingProfile = resolvedCustomerId
    ? await ChallanBrandingProfile.findOne({ customerId: resolvedCustomerId }).lean()
    : null;

  // Pre-fetch custom logo buffer before entering the synchronous PDFDocument callback
  let customLogoBuffer = null;
  if (brandingProfile?.useCustomBranding && brandingProfile.logoUrl) {
    try {
      const axios = require('axios');
      const resp = await axios.get(brandingProfile.logoUrl, { responseType: 'arraybuffer', timeout: 5000 });
      customLogoBuffer = Buffer.from(resp.data);
    } catch (_) { /* fetch failed — logo will be skipped silently */ }
  }

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks = [];
      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end',  () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const v     = challan.vendorDetails;
      const d     = challan.deliverTo;
      const L     = 40;                        // left margin
      const pageW = doc.page.width - 2 * L;   // usable width (515 on A4)
      const R     = L + pageW;                 // right edge x

      const challanDate = new Date(challan.challanDate)
        .toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
        .replace(/\//g, '/');

      // Resolve branding: custom profile overrides ProcurAI defaults when active.
      // When useCustom is true, use the profile value unconditionally (even empty
      // string is a valid intentional value — e.g. blank website). Only fall back
      // to vendorDetails when useCustom is false.
      const useCustom = brandingProfile?.useCustomBranding === true;
      const brand = {
        companyName: useCustom ? (brandingProfile.companyName || '') : (v.companyName || 'ProcurAI Technologies Pvt. Ltd.'),
        gstin:       useCustom ? (brandingProfile.gstin   || '')     : (v.gstin   || ''),
        phone:       useCustom ? (brandingProfile.phone   || '')     : (v.phone   || ''),
        email:       useCustom ? (brandingProfile.email   || '')     : (v.email   || ''),
        website:     useCustom ? (brandingProfile.website || '')     : (v.website || ''),
        // addressLines: custom profile stores a single free-text string;
        // ProcurAI default uses the pre-split vendorDetails fields.
        addressLines: useCustom
          ? [brandingProfile.companyAddress || '']
          : [
              `${v.addressLine1},`,
              `${v.addressLine2}.`,
              `${v.city} ${v.state} ${v.pincode}, ${v.country}`
            ],
        logoUrl:   useCustom ? (brandingProfile.logoUrl  || null) : null,
        termsText: useCustom ? (brandingProfile.termsText || null) : null
      };

      // ── SECTION 1: HEADER ROW ────────────────────────────────────────────────
      const HEADER_TOP = 36;

      // Left: ProcurAI logo (or custom branding logo)
      const logoPath = path.join(__dirname, '../assets/procurai-logo.png');
      try {
        if (customLogoBuffer) {
          doc.image(customLogoBuffer, L, HEADER_TOP, { height: 44, fit: [160, 44] });
        } else if (!brand.logoUrl) {
          // Default ProcurAI local asset
          doc.image(logoPath, L, HEADER_TOP, { height: 44, fit: [160, 44] });
        }
        // If logoUrl was set but fetch failed, skip logo silently (no crash)
      } catch (_) { /* logo render failed — skip silently */ }

      // Right: title block — "Delivery Challan" title, label, number
      doc.fontSize(22).font('Helvetica-Bold').fillColor('#000000')
        .text('Delivery Challan', L, HEADER_TOP, { align: 'right', width: pageW });
      doc.fontSize(8).font('Helvetica').fillColor('#64748b')
        .text('Delivery Challan #', L, HEADER_TOP + 26, { align: 'right', width: pageW });
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#000000')
        .text(challan.challanNumber, L, HEADER_TOP + 37, { align: 'right', width: pageW });

      // Full-width bold divider
      const DIVIDER_Y = HEADER_TOP + 56;
      doc.moveTo(L, DIVIDER_Y).lineTo(R, DIVIDER_Y)
        .lineWidth(2).strokeColor('#1e293b').stroke();

      // ── SECTION 2: COMPANY INFO BOX ─────────────────────────────────────────
      // Measure content height dynamically so long wrapped addresses don't overflow.
      const BOX_TOP  = DIVIDER_Y + 10;
      const BOX_PAD  = 10;
      const BOX_TEXT_W = pageW - BOX_PAD * 2;  // inner content width for wrapping

      // Pre-measure each content row at the font sizes used below
      const nameH    = doc.fontSize(10).heightOfString(brand.companyName, { width: BOX_TEXT_W });
      const addrH    = brand.addressLines.reduce((sum, line) =>
        sum + doc.fontSize(7.5).heightOfString(line, { width: BOX_TEXT_W }), 0);
      const gstinH   = doc.fontSize(7.5).heightOfString(`GSTIN: ${brand.gstin || ''}`, { width: BOX_TEXT_W });
      const contactH = doc.fontSize(7.5).heightOfString(
        `${brand.phone}  ·  ${brand.email}  ·  ${brand.website}`, { width: BOX_TEXT_W });
      const BOX_H = BOX_PAD + nameH + 3 + addrH + 3 + gstinH + 2 + contactH + BOX_PAD;

      doc.rect(L, BOX_TOP, pageW, BOX_H).fill('#f1f5f9');

      const bx = L + BOX_PAD;
      let by   = BOX_TOP + BOX_PAD;

      doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
        .text(brand.companyName, bx, by, { width: BOX_TEXT_W });
      by += nameH + 3;

      doc.fontSize(7.5).font('Helvetica').fillColor('#475569');
      for (const line of brand.addressLines) {
        const lh = doc.heightOfString(line, { width: BOX_TEXT_W });
        doc.text(line, bx, by, { width: BOX_TEXT_W });
        by += lh;
      }
      by += 3; // gap before GSTIN

      // GSTIN line: gray label + bold value inline
      doc.fontSize(7.5).font('Helvetica').fillColor('#64748b')
        .text('GSTIN: ', bx, by, { continued: true })
        .font('Helvetica-Bold').fillColor('#000000')
        .text(brand.gstin || '', { width: BOX_TEXT_W });
      by += gstinH + 2;

      // Contact line: phone · email · website all muted
      doc.fontSize(7.5).font('Helvetica').fillColor('#64748b')
        .text(`${brand.phone}  ·  ${brand.email}  ·  ${brand.website}`, bx, by, { width: BOX_TEXT_W });

      // ── SECTION 3: TWO-COLUMN DELIVER TO / CHALLAN DETAILS ──────────────────
      const SEC3_TOP  = BOX_TOP + BOX_H + 14;
      const colW      = (pageW - 1) / 2;   // 1 px for the divider
      const COL_MID   = L + colW;          // x of vertical divider
      const COL_R_X   = COL_MID + 10;      // left edge of right column text
      const COL_R_W   = colW - 10;         // usable width of right column

      // ── LEFT COLUMN: DELIVER TO ──────────────────────────────────────────────
      doc.fontSize(7).font('Helvetica-Bold').fillColor('#94a3b8')
        .text('DELIVER TO', L, SEC3_TOP);

      let ly = SEC3_TOP + 11;
      // For branded DCs: use deliveryRecipientName if set; omit name line if null.
      // For default DCs: use gstTradeName / branchName as before.
      const deliverToName = useCustom
        ? (linkedOrder?.deliveryRecipientName || null)
        : (d.gstTradeName || d.branchName || '—');
      if (deliverToName) {
        doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
          .text(deliverToName, L, ly, { width: colW - 8 });
        ly += 14;
      }

      doc.fontSize(8).font('Helvetica').fillColor('#000000');
      if (d.addressLine1) { doc.text(d.addressLine1, L, ly, { width: colW - 8 }); ly += 11; }
      if (d.addressLine2) { doc.text(d.addressLine2, L, ly, { width: colW - 8 }); ly += 11; }
      const cityLine = [d.city, d.state, d.pincode].filter(Boolean).join(', ');
      if (cityLine) { doc.text(cityLine, L, ly, { width: colW - 8 }); ly += 11; }
      if (d.country)  { doc.text(d.country, L, ly, { width: colW - 8 }); ly += 11; }

      if (d.gstin) {
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text('GSTIN: ', L, ly, { continued: true })
          .font('Helvetica-Bold').fillColor('#000000').text(d.gstin);
        ly += 11;
      }

      if (challan.placeOfSupply) {
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#000000')
          .text('Place Of Supply: ', L, ly, { continued: true })
          .font('Helvetica').text(challan.placeOfSupply);
        ly += 11;
      }

      // ── RIGHT COLUMN: CHALLAN DETAILS ────────────────────────────────────────
      doc.fontSize(7).font('Helvetica-Bold').fillColor('#94a3b8')
        .text('CHALLAN DETAILS', COL_R_X, SEC3_TOP);

      const metaRows = [
        ['Challan Date', challanDate],
        ['Challan Type', challan.challanType || 'Sale'],
        ['Order Ref',    orderRef],
        ['Invoice',      invoiceLabel],
      ];

      let ry = SEC3_TOP + 11;
      for (const [label, value] of metaRows) {
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(label, COL_R_X, ry);
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#000000')
          .text(value, COL_R_X, ry, { align: 'right', width: COL_R_W });
        ry += 14;
      }

      // Vertical divider between the two columns
      const SEC3_BOTTOM = Math.max(ly, ry) + 6;
      doc.moveTo(COL_MID, SEC3_TOP - 2).lineTo(COL_MID, SEC3_BOTTOM)
        .lineWidth(0.5).strokeColor('#cbd5e1').stroke();

      // Thin horizontal divider below the two-column section
      doc.moveTo(L, SEC3_BOTTOM).lineTo(R, SEC3_BOTTOM)
        .lineWidth(0.5).strokeColor('#cbd5e1').stroke();

      // ── SECTION 4: ITEMS TABLE ───────────────────────────────────────────────
      const tableTop  = SEC3_BOTTOM + 12;
      const colWidths = { num: 28, item: pageW - 28 - 80 - 70, hsn: 80, qty: 70 };
      const colX = {
        num:  L,
        item: L + colWidths.num,
        hsn:  L + colWidths.num + colWidths.item,
        qty:  L + colWidths.num + colWidths.item + colWidths.hsn
      };

      // Header row — dark charcoal/navy
      doc.rect(L, tableTop, pageW, 18).fill('#1e2d3d');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#ffffff');
      doc.text('#',                colX.num  + 4, tableTop + 5, { width: colWidths.num  - 4 });
      doc.text('Item & Description', colX.item + 4, tableTop + 5, { width: colWidths.item - 8 });
      doc.text('HSN/SAC',          colX.hsn  + 4, tableTop + 5, { width: colWidths.hsn  - 4, align: 'right' });
      doc.text('Qty',              colX.qty  + 4, tableTop + 5, { width: colWidths.qty  - 4, align: 'right' });

      // Data rows
      let rowY = tableTop + 18;
      for (const item of challan.items) {
        const rowH = item.description ? 28 : 18;
        const bg   = item.srNo % 2 === 0 ? '#f8fafc' : '#ffffff';
        doc.rect(L, rowY, pageW, rowH).fill(bg);

        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(String(item.srNo), colX.num + 4, rowY + 5, { width: colWidths.num - 4 });

        doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b')
          .text(item.itemName, colX.item + 4, rowY + 5, { width: colWidths.item - 8 });
        if (item.description) {
          doc.fontSize(7).font('Helvetica').fillColor('#64748b')
            .text(item.description, colX.item + 4, rowY + 16, { width: colWidths.item - 8 });
        }

        doc.fontSize(8).font('Helvetica').fillColor('#475569')
          .text(item.hsnCode || '—', colX.hsn + 4, rowY + 5, { width: colWidths.hsn - 4, align: 'right' });

        doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b')
          .text(`${Number(item.quantity).toFixed(2)} ${item.unit}`, colX.qty + 4, rowY + 5, { width: colWidths.qty - 4, align: 'right' });

        rowY += rowH;
      }

      // Table outer border
      doc.rect(L, tableTop, pageW, rowY - tableTop).lineWidth(0.5).strokeColor('#e2e8f0').stroke();

      // ── SECTION 5: FOOTER ────────────────────────────────────────────────────
      rowY += 8;
      doc.moveTo(L, rowY).lineTo(R, rowY).lineWidth(1.5).strokeColor('#1e293b').stroke();
      rowY += 6;
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#334155')
        .text('Items in Total: ', L, rowY, { continued: true })
        .fillColor('#1e293b').text(String(challan.totalItemsCount));

      if (useCustom) {
        // White-labeled DC: show disclaimer + optional terms; no signature block.
        if (brand.termsText) {
          doc.fontSize(7).font('Helvetica').fillColor('#64748b')
            .text(brand.termsText, L, rowY + 14, { width: pageW * 0.6 });
        }
        doc.fontSize(7).font('Helvetica').fillColor('#94a3b8')
          .text(
            'This is a system generated Delivery Challan, Does not require Signature.',
            L, rowY + (brand.termsText ? 26 : 14),
            { width: pageW * 0.6 }
          );
        // "For, <companyName>" — bottom-right, matching Authorized Signatory style
        doc.fontSize(7).font('Helvetica').fillColor('#64748b')
          .text(`For, ${brand.companyName}`, L, rowY + 20, { align: 'right', width: pageW });
      } else {
        // Default ProcurAI DC: show signature block; no disclaimer.
        const sigY    = rowY + 20;
        const sigPath = path.join(__dirname, '../assets/signature.png');
        try {
          doc.image(sigPath, L + pageW - 160, sigY, { width: 160, height: 50 });
        } catch (_) {
          doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b')
            .text('Authorized Signature', L, sigY, { align: 'right', width: pageW });
        }
        doc.fontSize(7).font('Helvetica').fillColor('#64748b')
          .text('Authorized Signatory', L, sigY + 54, { align: 'right', width: pageW });
        doc.fontSize(7).font('Helvetica-Bold').fillColor('#1e293b')
          .text(challan.authorizedSignatory || 'Niladri Talukdar', L, sigY + 64, { align: 'right', width: pageW });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateChallanForOrder, generateChallanPdf };
