const path = require('path');
const env = process.env.NODE_ENV || 'local';
// override: false ensures environment variables (already in process.env) take priority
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
const marginRoutes = require('./routes/margin');
const paymentsRoutes = require('./routes/payments');
const walletRoutes = require('./routes/wallet');
const imageRoutes = require('./routes/images');
const chatbotRoutes = require('./chatbot/routes');
const billParserRoutes = require('./routes/billParser');
const cxoDashboardRoutes = require('./routes/cxoDashboard');
const auditLogRoutes = require('./routes/auditLogs');
const testUserRoutes = require('./routes/testUsers');
const priceDiscoveryRoutes = require('./routes/priceDiscovery');
const zohoBooksRoutes = require('./routes/zohoBooks');
const tasksRoutes = require('./routes/tasks/index');
const app = express();
// Swagger API docs — only loaded and served in local/development (reduces production memory & startup)
if (env === 'local' || env === 'development') {
  const swaggerUi = require('swagger-ui-express');
  const swaggerSpec = require('./config/swagger');
  app.get('/swagger-token', (req, res) => {
    const token = process.env.SWAGGER_DEV_TOKEN;
    if (!token) return res.status(404).json({ error: 'SWAGGER_DEV_TOKEN not set in env' });
    res.json({ token });
  });
  app.use('/swagger', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    swaggerOptions: { persistAuthorization: true },
    customJsStr: `
      fetch('/swagger-token').then(r => r.json()).then(data => {
        if (data.token && window.ui) {
          window.ui.preauthorizeApiKey('bearerAuth', data.token);
          console.log('[Swagger] Auto-authorized via SWAGGER_DEV_TOKEN');
        }
      }).catch(() => {});
    `
  }));
  app.get('/swagger.json', (req, res) => res.json(swaggerSpec));
}
// Connect to database
connectDB().then(async () => {
  // Drop old global unique email index (replaced by compound email+vendorClientId)
  const dropOldEmailIndex = require('./migrations/dropOldEmailIndex');
  await dropOldEmailIndex();
  // Migrate InvoiceSetting: remove vendorId, deduplicate
  const migrateInvoiceSettings = require('./migrations/migrateInvoiceSettings');
  await migrateInvoiceSettings();

  // Fix wallet transactions: invoice payments recorded as order_payment → invoice_payment
  const migrateInvoicePaymentTransactions = require('./migrations/migrateInvoicePaymentTransactions');
  await migrateInvoicePaymentTransactions();

  const dropContractNumberIndex = require('./migrations/dropContractNumberIndex');
  await dropContractNumberIndex();

  const { autoSeedDatabase } = require('./utils/autoSeed');
  await autoSeedDatabase();
  // Start SLA monitoring cron job
  startSLAMonitoring();
});
// Security middleware — relax CSP only in dev for Swagger UI
// Build img-src CSP directive — include R2 public URL if configured
const imgSrcDirective = [
  "'self'", 'data:', 'blob:',
  'https://*.s3.ap-south-1.amazonaws.com',
  'https://images.unsplash.com',
  'https://d1843be6r77jim.cloudfront.net'
];
if (process.env.R2_PUBLIC_URL) {
  imgSrcDirective.push(process.env.R2_PUBLIC_URL);
}
const cspDirectives = {
  ...helmet.contentSecurityPolicy.getDefaultDirectives(),
  'img-src': imgSrcDirective,
};
if (env === 'local' || env === 'development') {
  cspDirectives['img-src'].push('http://localhost:*');
  cspDirectives['script-src'] = ["'self'", "'unsafe-inline'", "'unsafe-eval'"];
  cspDirectives['style-src'] = ["'self'", "'unsafe-inline'"];
}
app.use(helmet({
  contentSecurityPolicy: { directives: cspDirectives },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
  : [];

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (mobile apps, curl, server-to-server)
    if (!origin) return callback(null, true);
    // In local/development, allow all origins for convenience
    if (env === 'local' || env === 'development') return callback(null, true);
    // In production, only allow explicitly listed origins
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key']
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

// Serve static files with CORS headers so canvas can read pixels for color extraction
app.use('/uploads', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
  next()
}, express.static('uploads'));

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
// Price Discovery integration (service-to-service; additive module).
// Mounted BEFORE the bare `/api/v1` routers (orderApprovals/budgets/tat),
// each of which applies human `authenticate` at the router root and would
// otherwise intercept `/api/v1/price-discovery/*` since app.use('/api/v1', …)
// matches any sub-path. Its own serviceAuth guards these routes.
app.use('/api/v1/price-discovery', priceDiscoveryRoutes);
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
app.use('/api/v1/cxo-dashboard', cxoDashboardRoutes);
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
app.use('/api/v1/margins', marginRoutes);
app.use('/api/v1/payments', paymentsRoutes);
app.use('/api/v1/wallet', walletRoutes);
app.use('/api/v1/images', imageRoutes);
app.use('/api/v1/chatbot', chatbotRoutes);
app.use('/api/v1/bill-parser', billParserRoutes);
app.use('/api/v1/audit-logs', auditLogRoutes);
app.use('/api/v1/customers/:customerId/test-users', testUserRoutes);
app.use('/api/v1/zoho', zohoBooksRoutes);
app.use('/api/v1/tasks', tasksRoutes);
// Order-scoped challan routes
const { authenticate, authorize } = require('./middleware/auth');
const { getChallanByOrder, generateChallanManually } = require('./controllers/deliveryChallanController');
const { USER_ROLES } = require('./config/constants');
app.get('/api/v1/orders/:orderId/challan', authenticate, getChallanByOrder);
app.post('/api/v1/orders/:orderId/challan/generate', authenticate, authorize([USER_ROLES.SUPER_ADMIN]), generateChallanManually);

const PORT = process.env.PORT || 3000;

// Mount PD and start server
async function startServer() {
  try {
    // Load PD's .env into process.env before importing (PD config reads from there).
    // In production, these vars should be set in the main server's environment.
    // This dotenv call is a fallback for local dev where PD has its own .env file.
    const pdEnvPath = path.resolve(__dirname, '..', 'price-discovery', '.env');
    if (require('fs').existsSync(pdEnvPath)) {
      require('dotenv').config({ path: pdEnvPath });
    }
    
    const { default: priceDiscoveryRouter } = await import('../price-discovery/dist/src/index.js');
    app.use('/eshop-api', priceDiscoveryRouter);
    console.log('Price Discovery mounted at /eshop-api');
  } catch (err) {
    console.warn('Price Discovery mount failed:', err.message);
    // Don't crash the main server if PD can't load — log and continue.
  }

  // Error handling (MUST be AFTER all routes including PD)
  app.use(notFound);
  app.use(errorHandler);

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    logger.info(`Server started on port ${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

module.exports = app;
