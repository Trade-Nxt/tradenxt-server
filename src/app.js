const path = require('path');
const env = process.env.NODE_ENV || 'local';
// override: false ensures Azure App Settings (already in process.env) take priority
// .env file values are only used as fallback defaults
require('dotenv').config({ path: path.resolve(__dirname, '..', `.env.${env}`), override: false });
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/database');
const { errorHandler, notFound, logger } = require('./middleware/errorHandler');
const { startSLAMonitoring } = require('./jobs/slaMonitor');

// Route imports
const authRoutes = require('./routes/auth');
const roleVerifyRoutes = require('./routes/roleVerifyRoutes');
const customerRoutes = require('./routes/customers');
const bulkCustomerRoutes = require('./routes/bulkCustomerRoutes');
const userRoutes = require('./routes/users');
const categoryRoutes = require('./routes/categories');
const productRoutes = require('./routes/products');
const pricingRoutes = require('./routes/pricing');
const catalogRoutes = require('./routes/catalog');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const reportRoutes = require('./routes/reports');
const branchRoutes = require('./routes/branches');
const orderApprovalRoutes = require('./routes/orderApprovals');
const budgetRoutes = require('./routes/budgets');
const invoiceRoutes = require('./routes/invoiceRoutes');
const combinedUploadRoutes = require('./routes/combinedUpload');
const hsnRoutes = require('./routes/hsn');
const savedAddressRoutes = require('./routes/savedAddressRoutes');
const deliveryChallanRoutes = require('./routes/deliveryChallanRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const vendorRoutes = require('./routes/vendors');
const routingRoutes = require('./routes/routing');
const vendorOrderRoutes = require('./routes/vendorOrders');
const vendorApiRoutes = require('./routes/vendor');
const shipmentRoutes = require('./routes/shipments');
const vendorRateCardRoutes = require('./routes/vendorRateCards');
const vendorRateContractRoutes = require('./routes/vendorRateContracts');
const vendorComparisonRoutes = require('./routes/vendorComparison');
const vendorCatalogRequestRoutes = require('./routes/vendorCatalogRequests');
const vendorRequestRoutes = require('./routes/vendorRequests');
const clientRateCardRoutes = require('./routes/clientRateCards');
const clientVendorRoutes = require('./routes/clientVendor');
const invoiceSettingRoutes = require('./routes/invoiceSettings');
const paymentCycleRoutes = require('./routes/paymentCycles');
const tatRoutes = require('./routes/tat.routes');

const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const app = express();

// Swagger API docs — enabled unless DISABLE_SWAGGER=true
const swaggerEnabled = process.env.DISABLE_SWAGGER !== 'true';
if (swaggerEnabled) {
  app.get('/swagger-token', async (req, res) => {
    const jwt = require('jsonwebtoken');
    try {
      const User = require('./models/User');
      const admin = await User.findOne({ email: 'admin@tradenxt.com' });
      if (admin) {
        if (admin.lockUntil || admin.loginAttempts > 0) {
          admin.lockUntil = undefined;
          admin.loginAttempts = 0;
          await admin.save();
        }
        const token = jwt.sign({ id: admin._id, role: admin.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
        return res.json({ token });
      }
      res.status(404).json({ error: 'Admin user not found' });
    } catch(e) {
      res.status(500).json({ error: e.message });
    }
  });
  app.use('/swagger', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    swaggerOptions: { persistAuthorization: true },
    customJsStr: `
      fetch('/swagger-token').then(r => r.json()).then(data => {
        if (data.token && window.ui) {
          window.ui.preauthorizeApiKey('bearerAuth', data.token);
          console.log('[Swagger] Auto-authorized as admin@tradenxt.com');
        }
      }).catch(e => console.warn('[Swagger] Auto-auth failed:', e));
    `
  }));
  app.get('/swagger.json', (req, res) => res.json(swaggerSpec));
}

// Connect to database
connectDB().then(async () => {
  // Drop old global unique email index (replaced by compound email+vendorClientId)
  const dropOldEmailIndex = require('./migrations/dropOldEmailIndex');
  await dropOldEmailIndex();

  const { autoSeedDatabase } = require('./utils/autoSeed');
  await autoSeedDatabase();

  // Start SLA monitoring cron job
  startSLAMonitoring();
});

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'img-src': ["'self'", 'data:', 'blob:', 'http://localhost:*', 'https://*.blob.core.windows.net', 'https://images.unsplash.com'],
      // Allow inline scripts for Swagger UI
      'script-src': ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      'style-src': ["'self'", "'unsafe-inline'"],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 1000,
  message: 'Too many requests from this IP'
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files
app.use('/uploads', express.static('uploads'));

// Logging
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/auth', roleVerifyRoutes);
app.use('/api/v1/customers', bulkCustomerRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/pricing', pricingRoutes);
app.use('/api/v1/catalog', catalogRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/branches', branchRoutes);
app.use('/api/v1/branches/:branchId/saved-addresses', savedAddressRoutes);
app.use('/api/v1/customers/:branchId/saved-addresses', savedAddressRoutes); // central_admin uses customerId as branchId key
app.use('/api/v1/vendor-requests', vendorRequestRoutes);
app.use('/api/v1', orderApprovalRoutes);
app.use('/api/v1', budgetRoutes);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/combined-upload', combinedUploadRoutes);
app.use('/api/v1/hsn', hsnRoutes);
app.use('/api/v1/challans', deliveryChallanRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/vendors', vendorRoutes);
app.use('/api/v1/routing', routingRoutes);
app.use('/api/v1/vendor-orders', vendorOrderRoutes);
app.use('/api/v1/vendor', vendorApiRoutes);
app.use('/api/v1/shipments', shipmentRoutes);
app.use('/api/v1/vendor-rate-cards', vendorRateCardRoutes);
app.use('/api/v1/vendor-rate-contracts', vendorRateContractRoutes);
app.use('/api/v1/vendor-comparison', vendorComparisonRoutes);
app.use('/api/v1/vendor-catalog-requests', vendorCatalogRequestRoutes);
app.use('/api/v1/client-rate-cards', clientRateCardRoutes);
app.use('/api/v1/client-vendor', clientVendorRoutes);
app.use('/api/v1/invoice-settings', invoiceSettingRoutes);
app.use('/api/v1/payment-cycles', paymentCycleRoutes);
app.use('/api/v1', tatRoutes);

// Order-scoped challan routes
const { authenticate, authorize } = require('./middleware/auth');
const { getChallanByOrder, generateChallanManually } = require('./controllers/deliveryChallanController');
const { USER_ROLES } = require('./config/constants');
app.get('/api/v1/orders/:orderId/challan', authenticate, getChallanByOrder);
app.post('/api/v1/orders/:orderId/challan/generate', authenticate, authorize([USER_ROLES.SUPER_ADMIN]), generateChallanManually);

// Error handling
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  logger.info(`Server started on port ${PORT}`);
});

module.exports = app;