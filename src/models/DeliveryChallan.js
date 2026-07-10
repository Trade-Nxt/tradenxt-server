const mongoose = require('mongoose');

const deliveryChallanSchema = new mongoose.Schema({
  challanNumber: { type: String, unique: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  challanDate: { type: Date, default: Date.now },
  challanType: { type: String, enum: ['Sale', 'Return', 'Job Work', 'Others'], default: 'Sale' },

  vendorDetails: {
    companyName:  { type: String, default: 'ProcurAI Technologies Pvt. Ltd.' },
    addressLine1: { type: String, default: 'Easy Works. #349-354 3rd Floor, JMD Megapolis' },
    addressLine2: { type: String, default: 'Sohna Road, Sector 48' },
    city:         { type: String, default: 'Gurgaon' },
    state:        { type: String, default: 'Haryana' },
    pincode:      { type: String, default: '122018' },
    country:      { type: String, default: 'India' },
    gstin:        { type: String, default: '06AAQCP0348B1ZM' },
    phone:        { type: String, default: '8884020208' },
    email:        { type: String, default: 'hello@procurai.tech' },
    website:      { type: String, default: 'www.procurai.tech' }
  },

  deliverTo: {
    branchName:   { type: String, required: true },
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city:         { type: String, default: '' },
    state:        { type: String, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' },
    gstin:        { type: String, default: '' },
    gstTradeName: { type: String, default: '' }
  },

  placeOfSupply: { type: String },

  items: [{
    srNo:        { type: Number },
    itemName:    { type: String, required: true },
    description: { type: String, default: '' },
    hsnCode:     { type: String, default: '' },
    quantity:    { type: Number, required: true },
    unit:        { type: String, default: 'pcs' }
  }],

  totalItemsCount:     { type: Number },
  authorizedSignatory: { type: String, default: 'Niladri Talukdar' },
  cancellationReason:  { type: String, default: '' },

  status: { type: String, enum: ['generated', 'cancelled'], default: 'generated' },

  // QR Code for verification
  qrCode: { type: String, default: null }, // base64 data URL
  verificationUrl: { type: String, default: null },

  generatedBy: { type: mongoose.Schema.Types.Mixed, ref: 'User' },

  branchId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
  invoiceStatus: { type: String, enum: ['uninvoiced', 'invoiced'], default: 'uninvoiced' },
  invoiceId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
  invoicedAt:    { type: Date, default: null }
}, { timestamps: true });

deliveryChallanSchema.pre('save', async function (next) {
  if (this.isNew && !this.challanNumber) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await this.constructor.countDocuments();
      const candidate = `DC-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await this.constructor.exists({ challanNumber: candidate });
      if (!exists) { this.challanNumber = candidate; break; }
    }
    if (!this.challanNumber) {
      this.challanNumber = `DC-${year}-TNXT-${Date.now()}`;
    }
  }
  next();
});

deliveryChallanSchema.index({ orderId: 1 });
deliveryChallanSchema.index({ challanNumber: 1 });
deliveryChallanSchema.index({ createdAt: -1 });
deliveryChallanSchema.index({ branchId: 1 });
deliveryChallanSchema.index({ invoiceStatus: 1 });

module.exports = mongoose.model('DeliveryChallan', deliveryChallanSchema);
