function buildApprovalEmailHtml(order) {
  const orderDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'N/A';
  const vendorName = order.assignedVendorName || 'the assigned vendor';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2e7d32;">Order Accepted by Vendor</h2>
      <p>Your order has been accepted and is now being processed.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr>
          <td style="padding: 8px; font-weight: bold; width: 40%;">Order Number</td>
          <td style="padding: 8px;">${order.orderNumber || 'N/A'}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Date</td>
          <td style="padding: 8px;">${orderDate}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Vendor</td>
          <td style="padding: 8px;">${vendorName}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Value</td>
          <td style="padding: 8px;">₹${order.totals?.grandTotal?.toLocaleString('en-IN') || 'N/A'}</td>
        </tr>
      </table>
      <p>You will be notified when your order is dispatched.</p>
      <p style="color: #666; font-size: 13px;">Best regards,<br/>TradeNXT Team</p>
    </div>
  `;
}

function buildRejectionEmailHtml(order, rejectionReason) {
  const orderDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'N/A';
  const vendorName = order.assignedVendorName || 'the assigned vendor';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #c62828;">Order Rejected by Vendor</h2>
      <p>Unfortunately, your order has been rejected by the vendor. Our team will re-assign a vendor shortly.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr>
          <td style="padding: 8px; font-weight: bold; width: 40%;">Order Number</td>
          <td style="padding: 8px;">${order.orderNumber || 'N/A'}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Date</td>
          <td style="padding: 8px;">${orderDate}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Vendor</td>
          <td style="padding: 8px;">${vendorName}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Value</td>
          <td style="padding: 8px;">₹${order.totals?.grandTotal?.toLocaleString('en-IN') || 'N/A'}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold; color: #c62828;">Rejection Reason</td>
          <td style="padding: 8px; color: #c62828;">${rejectionReason}</td>
        </tr>
      </table>
      <p>No action is required from your side. We will notify you once a new vendor has been assigned.</p>
      <p style="color: #666; font-size: 13px;">Best regards,<br/>TradeNXT Team</p>
    </div>
  `;
}

function buildVendorAssignedEmailHtml(order, vendorOrder) {
  const orderDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'N/A';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1565c0;">New Order Assigned to You</h2>
      <p>A new order has been assigned to your account. Please review and accept or reject it at your earliest convenience.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr>
          <td style="padding: 8px; font-weight: bold; width: 40%;">Order Number</td>
          <td style="padding: 8px;">${order.orderNumber || 'N/A'}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Vendor Order Number</td>
          <td style="padding: 8px;">${vendorOrder.vendorOrderNumber || 'N/A'}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Order Date</td>
          <td style="padding: 8px;">${orderDate}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Value</td>
          <td style="padding: 8px;">&#8377;${order.totals?.grandTotal?.toLocaleString('en-IN') || 'N/A'}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Delivery Location</td>
          <td style="padding: 8px;">${vendorOrder.deliveryAddress?.city || 'N/A'}${vendorOrder.deliveryAddress?.state ? ', ' + vendorOrder.deliveryAddress.state : ''}</td>
        </tr>
      </table>
      <p>Please log in to the vendor portal to accept or reject this order.</p>
      <p style="color: #666; font-size: 13px;">Best regards,<br/>TradeNXT Team</p>
    </div>
  `;
}

function buildDeliveredClientEmailHtml(order, vendorOrder) {
  const orderDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'N/A';
  const deliveryDate = vendorOrder.actualDeliveryDate
    ? new Date(vendorOrder.actualDeliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'N/A';
  const vendorName = order.assignedVendorName || 'the assigned vendor';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2e7d32;">Your Order Has Been Delivered</h2>
      <p>Great news! Your order has been successfully delivered.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr>
          <td style="padding: 8px; font-weight: bold; width: 40%;">Order Number</td>
          <td style="padding: 8px;">${order.orderNumber || 'N/A'}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Date</td>
          <td style="padding: 8px;">${orderDate}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Delivered By</td>
          <td style="padding: 8px;">${vendorName}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Delivery Date</td>
          <td style="padding: 8px;">${deliveryDate}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Order Value</td>
          <td style="padding: 8px;">&#8377;${order.totals?.grandTotal?.toLocaleString('en-IN') || 'N/A'}</td>
        </tr>
      </table>
      <p>If you have any concerns about this delivery, please contact your TradeNXT account manager.</p>
      <p style="color: #666; font-size: 13px;">Best regards,<br/>TradeNXT Team</p>
    </div>
  `;
}

function buildDeliveredVendorEmailHtml(order, vendorOrder) {
  const deliveryDate = vendorOrder.actualDeliveryDate
    ? new Date(vendorOrder.actualDeliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'N/A';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2e7d32;">Delivery Confirmed</h2>
      <p>This is a confirmation that the delivery for the following order has been recorded in our system.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr>
          <td style="padding: 8px; font-weight: bold; width: 40%;">Order Number</td>
          <td style="padding: 8px;">${order.orderNumber || 'N/A'}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Vendor Order Number</td>
          <td style="padding: 8px;">${vendorOrder.vendorOrderNumber || 'N/A'}</td>
        </tr>
        <tr>
          <td style="padding: 8px; font-weight: bold;">Delivery Date Recorded</td>
          <td style="padding: 8px;">${deliveryDate}</td>
        </tr>
        <tr style="background: #f5f5f5;">
          <td style="padding: 8px; font-weight: bold;">Order Value</td>
          <td style="padding: 8px;">&#8377;${order.totals?.grandTotal?.toLocaleString('en-IN') || 'N/A'}</td>
        </tr>
      </table>
      <p>Your performance metrics have been updated. Thank you for fulfilling this order.</p>
      <p style="color: #666; font-size: 13px;">Best regards,<br/>TradeNXT Team</p>
    </div>
  `;
}

function buildDispatchedChallanEmailHtml(order, challan) {
  const dispatchDate = new Date(challan.challanDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const itemRows = challan.items.map(item =>
    `<tr>
      <td style="padding:8px;border:1px solid #e0e0e0;">${item.srNo}</td>
      <td style="padding:8px;border:1px solid #e0e0e0;">${item.itemName}</td>
      <td style="padding:8px;border:1px solid #e0e0e0;">${Number(item.quantity).toFixed(2)} ${item.unit}</td>
      <td style="padding:8px;border:1px solid #e0e0e0;">${item.hsnCode || '\u2014'}</td>
    </tr>`
  ).join('');

  return `
    <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto;">
      <h2 style="color: #1565c0;">Your Order Has Been Dispatched</h2>
      <p>Order <strong>${order.orderNumber}</strong> has been dispatched. The Delivery Challan PDF is attached to this email for your records.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px;font-weight:bold;width:40%;">Challan Number</td>
          <td style="padding:8px;">${challan.challanNumber}</td>
        </tr>
        <tr style="background:#f5f5f5;">
          <td style="padding:8px;font-weight:bold;">Dispatch Date</td>
          <td style="padding:8px;">${dispatchDate}</td>
        </tr>
        <tr>
          <td style="padding:8px;font-weight:bold;">Order Number</td>
          <td style="padding:8px;">${order.orderNumber}</td>
        </tr>
        <tr style="background:#f5f5f5;">
          <td style="padding:8px;font-weight:bold;">Deliver To</td>
          <td style="padding:8px;">${challan.deliverTo.branchName || ''}, ${challan.deliverTo.city || ''}</td>
        </tr>
      </table>
      <h3 style="color:#333;">Items in this Shipment</h3>
      <table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:13px;">
        <thead style="background:#e3f2fd;">
          <tr>
            <th style="padding:8px;border:1px solid #e0e0e0;text-align:left;">#</th>
            <th style="padding:8px;border:1px solid #e0e0e0;text-align:left;">Item</th>
            <th style="padding:8px;border:1px solid #e0e0e0;text-align:left;">Qty</th>
            <th style="padding:8px;border:1px solid #e0e0e0;text-align:left;">HSN</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
      </table>
      <p style="color:#555;font-size:13px;margin-top:16px;">Please check the attached PDF for the full Delivery Challan. Keep it handy when the shipment arrives to verify the items received.</p>
      <p style="color:#666;font-size:13px;">Best regards,<br/>TradeNXT Team</p>
    </div>
  `;
}

module.exports = { buildApprovalEmailHtml, buildRejectionEmailHtml, buildVendorAssignedEmailHtml, buildDeliveredClientEmailHtml, buildDeliveredVendorEmailHtml, buildDispatchedChallanEmailHtml };
