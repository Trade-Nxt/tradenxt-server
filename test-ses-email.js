const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env.local') });

const { buildVendorAssignedEmailHtml } = require('./src/utils/orderEmailTemplates');
const { sendEmail } = require('./src/services/emailService');

const mockOrder = {
  orderNumber: 'ORD-2026-TNXT-00001',
  createdAt: new Date(),
  totals: { grandTotal: 12500 },
  assignedVendorName: 'Test Vendor Co.'
};

const mockVendorOrder = {
  vendorOrderNumber: 'VO-2026-TNXT-00001',
  deliveryAddress: { city: 'Mumbai', state: 'Maharashtra' },
  actualDeliveryDate: null
};

(async () => {
  try {
    await sendEmail(
      'manvirsaini512@gmail.com',
      `New Order Assigned — ${mockOrder.orderNumber}`,
      buildVendorAssignedEmailHtml(mockOrder, mockVendorOrder)
    );
    console.log('✅ Vendor assignment email sent to manvirsaini512@gmail.com');
    process.exit(0);
  } catch (err) {
    console.error('❌ Email failed:', err.message);
    process.exit(1);
  }
})();
