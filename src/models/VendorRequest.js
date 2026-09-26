const mongoose = require('mongoose');

const vendorRequestSchema = new mongoose.Schema({
  requestCode: { type: String, unique: true },

  companyInfo: {
    companyName:     { type: String, required: true, trim: true },
    brandName:       { type: String, trim: true, default: null },
    gstNumber:       { type: String, required: true, trim: true, uppercase: true },
    panNumber:       { type: String, required: true, trim: true, uppercase: true },
    msmeNumber:      { type: String, required: true, trim: true, uppercase: true },
    businessType:    { type: String, enum: ['manufacturer', 'trader', 'distributor', 'service_provider'], required: true },
    yearEstablished: { type: Number },
    website:         { type: String, trim: true },
  },

  contactDetails: {
    primaryContact: { type: String, required: true, trim: true },
    email:          { type: String, required: true, lowercase: true, trim: true },
    phone:          { type: String, required: true, trim: true },
    alternatePhone: { type: String, trim: true },
    designation:    { type: String, trim: true },
  },

  warehouseAddress: {
    street:          { type: String, required: true, trim: true },
    city:            { type: String, required: true, trim: true },
    state:           { type: String, required: true, trim: true },
    pincode:         { type: String, required: true, trim: true },
    country:         { type: String, default: 'India' },
    additionalNotes: { type: String, trim: true },
  },

  categories: [{
    categoryId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
    categoryName: { type: String, trim: true },
    monthlyCapacity: {
      value: { type: Number },
      unit:  { type: String, enum: ['units', 'kg', 'litres'], default: 'units' },
    },
    leadTimeDays: { type: Number, default: 7 },
  }],

  additionalInfo: {
    shortBio:          { type: String, trim: true, maxlength: 500 },
    averageOrderValue: { type: Number },
    references:        { type: String, trim: true },
  },

  customCategories: { type: String, trim: true },

  ownerClientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },

  // Determines who should approve: 'admin' (super admin) or 'client_central_admin'
  targetApprover: {
    type: String,
    enum: ['admin', 'client_central_admin'],
    default: 'admin',
  },

  status: {
    type: String,
    enum: ['pending', 'under_review', 'approved', 'rejected'],
    default: 'pending',
  },

  submittedAt:     { type: Date, default: Date.now },
  reviewedAt:      { type: Date },
  reviewedBy:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectionReason: { type: String, trim: true },
  vendorId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
  notes:           { type: String, trim: true },
}, { timestamps: true });

vendorRequestSchema.pre('save', async function (next) {
  if (!this.requestCode) {
    const count = await mongoose.model('VendorRequest').countDocuments();
    this.requestCode = `VREQ${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

vendorRequestSchema.index({ 'contactDetails.email': 1 });
vendorRequestSchema.index({ status: 1 });
vendorRequestSchema.index({ submittedAt: -1 });
vendorRequestSchema.index({ targetApprover: 1, ownerClientId: 1 });

module.exports = mongoose.model('VendorRequest', vendorRequestSchema);
