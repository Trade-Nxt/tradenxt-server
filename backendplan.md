# TradeNXT Backend Development Plan - Phase 1 (REFINED)

## Critical Analysis & Improvements Made

### Issues Identified:
1. **Missing Vendor Schema** - Core to order fulfillment
2. **Category Schema Missing** - Referenced but not defined
3. **Inventory/Stock Management** - Not addressed
4. **Budget Tracking** - Monthly limits not enforced
5. **Approval Matrix Logic** - Oversimplified
6. **File Management** - No proper document schema
7. **Audit Trail** - Missing system-wide logging
8. **Performance Concerns** - No caching strategy

## Refined Tech Stack
- **Runtime**: Node.js (v20 LTS)
- **Framework**: Express.js + Helmet + CORS
- **Database**: MongoDB 7.0+ with Mongoose ODM
- **Cache**: Redis (session + pricing cache)
- **Authentication**: JWT + bcrypt + refresh tokens
- **File Storage**: AWS S3 + CloudFront CDN
- **Email**: AWS SES + templates
- **Validation**: Zod (better TypeScript support)
- **Queue**: Bull/BullMQ for background jobs
- **Monitoring**: Winston + Morgan logging
- **Testing**: Jest + Supertest + MongoDB Memory Server

## Project Structure
```
tradenxt-backend/
├── src/
│   ├── config/
│   │   ├── database.js
│   │   ├── auth.js
│   │   └── constants.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Customer.js
│   │   ├── Product.js
│   │   ├── PriceList.js
│   │   ├── Catalog.js
│   │   └── Order.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── customers.js
│   │   ├── products.js
│   │   ├── pricing.js
│   │   ├── catalogs.js
│   │   ├── orders.js
│   │   └── admin.js
│   ├── controllers/
│   ├── middleware/
│   ├── services/
│   ├── utils/
│   └── app.js
├── tests/
└── package.json
```

## Refined Database Schema Design

### 1. User Schema
```javascript
{
  _id: ObjectId,
  email: String (unique, lowercase),
  password: String (hashed),
  firstName: String,
  lastName: String,
  phone: String,
  role: String (enum: ['super_admin', 'ops_admin', 'customer_admin', 'approver', 'purchaser', 'viewer']),
  customerId: ObjectId (ref: Customer),
  locationAccess: [{
    locationId: ObjectId,
    permissions: [String] // ['view', 'order', 'approve']
  }],
  approvalLimits: {
    maxOrderValue: Number,
    requiresSecondaryApproval: Boolean
  },
  isActive: Boolean,
  lastLogin: Date,
  loginAttempts: Number,
  lockUntil: Date,
  createdAt: Date,
  updatedAt: Date
}
```

### 2. Customer Schema
```javascript
{
  _id: ObjectId,
  customerCode: String (unique), // Auto-generated: CUST001
  companyName: String,
  gstNumber: String (unique),
  panNumber: String (unique),
  contactDetails: {
    primaryContact: String,
    email: String (unique),
    phone: String,
    alternatePhone: String
  },
  addresses: {
    billing: {
      street: String,
      city: String,
      state: String,
      pincode: String,
      country: String (default: 'India')
    },
    shipping: [{
      name: String,
      street: String,
      city: String,
      state: String,
      pincode: String,
      isDefault: Boolean
    }]
  },
  locations: [{
    _id: ObjectId,
    name: String,
    type: String (enum: ['plant', 'warehouse', 'office']),
    address: Object,
    monthlyBudget: Number,
    budgetUsed: Number (default: 0),
    budgetPeriod: String (enum: ['monthly', 'quarterly']),
    isActive: Boolean
  }],
  onboarding: {
    currentStep: Number (default: 1),
    steps: [{
      stepNumber: Number,
      name: String,
      isCompleted: Boolean,
      completedAt: Date,
      completedBy: ObjectId
    }],
    isCompleted: Boolean
  },
  settings: {
    accessModes: [String] (enum: ['web', 'mobile']),
    paymentTerms: String (enum: ['net_15', 'net_30', 'net_45', 'advance']),
    approvalRequired: Boolean,
    maxOrderValue: Number,
    autoApprovalLimit: Number
  },
  catalogId: ObjectId (ref: Catalog),
  priceListIds: [ObjectId] (ref: PriceList), // Multiple price lists
  documents: [{
    type: String (enum: ['gst_certificate', 'pan_card', 'agreement']),
    fileName: String,
    filePath: String,
    uploadedAt: Date
  }],
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### 3. Category Schema (NEW)
```javascript
{
  _id: ObjectId,
  name: String,
  code: String (unique),
  parentId: ObjectId (ref: Category),
  level: Number, // 1=main, 2=sub, 3=sub-sub
  path: String, // "Electronics > Cables > HDMI"
  description: String,
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### 4. Product Schema (REFINED)
```javascript
{
  _id: ObjectId,
  sku: String (unique),
  name: String,
  description: String,
  shortDescription: String,
  categoryId: ObjectId (ref: Category),
  brand: String,
  specifications: [{
    name: String,
    value: String,
    unit: String
  }],
  images: [{
    url: String,
    alt: String,
    isPrimary: Boolean
  }],
  pricing: {
    basePrice: Number,
    mrp: Number,
    gstRate: Number,
    hsnCode: String
  },
  inventory: {
    unit: String (enum: ['piece', 'kg', 'meter', 'liter']),
    minOrderQty: Number,
    maxOrderQty: Number,
    stockStatus: String (enum: ['in_stock', 'low_stock', 'out_of_stock'])
  },
  tags: [String],
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### 5. PriceList Schema (REFINED)
```javascript
{
  _id: ObjectId,
  name: String,
  code: String (unique), // PL001
  customerId: ObjectId (ref: Customer),
  type: String (enum: ['customer_specific', 'location_specific', 'volume_based']),
  priority: Number, // Higher number = higher priority
  prices: [{
    productId: ObjectId (ref: Product),
    sku: String,
    customPrice: Number,
    minQty: Number,
    maxQty: Number,
    validFrom: Date,
    validTo: Date,
    locationIds: [ObjectId]
  }],
  categoryPricing: [{
    categoryId: ObjectId (ref: Category),
    discountPercent: Number,
    markupPercent: Number,
    minQty: Number
  }],
  volumeSlabs: [{
    minValue: Number,
    maxValue: Number,
    discountPercent: Number
  }],
  isActive: Boolean,
  createdBy: ObjectId (ref: User),
  createdAt: Date,
  updatedAt: Date
}
```

### 6. Catalog Schema (REFINED)
```javascript
{
  _id: ObjectId,
  name: String,
  code: String (unique), // CAT001
  customerId: ObjectId (ref: Customer),
  type: String (enum: ['full_catalog', 'restricted', 'custom']),
  products: [{
    productId: ObjectId (ref: Product),
    isVisible: Boolean,
    displayOrder: Number,
    locationIds: [ObjectId],
    customName: String, // Customer-specific product name
    customDescription: String
  }],
  categories: [{
    categoryId: ObjectId (ref: Category),
    isEnabled: Boolean,
    displayOrder: Number,
    locationIds: [ObjectId]
  }],
  settings: {
    showPrices: Boolean,
    allowOrdering: Boolean,
    showStock: Boolean
  },
  isActive: Boolean,
  createdBy: ObjectId (ref: User),
  createdAt: Date,
  updatedAt: Date
}
```

### 7. Vendor Schema (NEW - CRITICAL MISSING)
```javascript
{
  _id: ObjectId,
  vendorCode: String (unique), // VEN001
  companyName: String,
  contactPerson: String,
  email: String,
  phone: String,
  address: Object,
  gstNumber: String,
  panNumber: String,
  categories: [ObjectId] (ref: Category), // What they supply
  products: [ObjectId] (ref: Product),
  paymentTerms: String,
  rating: Number,
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### 8. Order Schema (REFINED)
```javascript
{
  _id: ObjectId,
  orderNumber: String (unique), // ORD-2024-001
  customerId: ObjectId (ref: Customer),
  locationId: ObjectId,
  placedBy: ObjectId (ref: User),
  items: [{
    _id: ObjectId, // For vendor assignment reference
    productId: ObjectId (ref: Product),
    sku: String,
    name: String,
    quantity: Number,
    unitPrice: Number,
    discountPercent: Number,
    discountAmount: Number,
    taxableAmount: Number,
    gstRate: Number,
    gstAmount: Number,
    totalAmount: Number
  }],
  totals: {
    subtotal: Number,
    totalDiscount: Number,
    taxableAmount: Number,
    gstTotal: Number,
    grandTotal: Number
  },
  deliveryDetails: {
    address: Object,
    expectedDate: Date,
    instructions: String
  },
  purchaseOrder: {
    number: String,
    document: String, // S3 path
    uploadedAt: Date
  },
  status: String (enum: ['draft', 'pending_approval', 'approved', 'rejected', 'processing', 'partially_shipped', 'shipped', 'delivered', 'cancelled']),
  budgetCheck: {
    monthlyBudget: Number,
    usedBudget: Number,
    remainingBudget: Number,
    isWithinBudget: Boolean
  },
  approvals: [{
    level: Number,
    approverId: ObjectId (ref: User),
    status: String (enum: ['pending', 'approved', 'rejected']),
    comments: String,
    timestamp: Date,
    isRequired: Boolean
  }],
  vendors: [{
    vendorId: ObjectId (ref: Vendor),
    vendorName: String,
    assignedItems: [ObjectId], // References to items._id
    status: String (enum: ['assigned', 'confirmed', 'processing', 'shipped', 'delivered']),
    expectedDelivery: Date,
    documents: [{
      type: String (enum: ['invoice', 'challan', 'pod', 'grn']),
      fileName: String,
      filePath: String,
      uploadedAt: Date
    }]
  }],
  timeline: [{
    status: String,
    timestamp: Date,
    updatedBy: ObjectId (ref: User),
    comments: String,
    metadata: Object // Additional context
  }],
  createdAt: Date,
  updatedAt: Date
}
```

### 9. AuditLog Schema (NEW - CRITICAL FOR COMPLIANCE)
```javascript
{
  _id: ObjectId,
  entityType: String (enum: ['user', 'customer', 'order', 'product', 'pricing']),
  entityId: ObjectId,
  action: String (enum: ['create', 'update', 'delete', 'login', 'approve', 'reject']),
  userId: ObjectId (ref: User),
  changes: {
    before: Object,
    after: Object
  },
  ipAddress: String,
  userAgent: String,
  timestamp: Date
}
```

## API Endpoints Structure

### Authentication Routes
```
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/refresh-token
POST /api/auth/forgot-password
POST /api/auth/reset-password
```

### Customer Management Routes
```
POST /api/customers                    // Create customer
GET /api/customers                     // List customers (admin)
GET /api/customers/:id                 // Get customer details
PUT /api/customers/:id                 // Update customer
DELETE /api/customers/:id              // Deactivate customer
POST /api/customers/:id/locations      // Add location
PUT /api/customers/:id/locations/:locId // Update location
POST /api/customers/:id/users          // Create user under customer
GET /api/customers/:id/onboarding      // Get onboarding status
PUT /api/customers/:id/onboarding      // Update onboarding step
```

### Product & Catalog Routes
```
GET /api/products                      // List products (with filters)
POST /api/products                     // Create product (admin)
PUT /api/products/:id                  // Update product (admin)
DELETE /api/products/:id               // Deactivate product (admin)
POST /api/products/bulk-upload         // Bulk upload products

GET /api/catalogs/my-catalog           // Get customer's catalog
GET /api/catalogs/:id                  // Get specific catalog (admin)
POST /api/catalogs                     // Create catalog (admin)
PUT /api/catalogs/:id                  // Update catalog (admin)
```

### Pricing Routes
```
GET /api/pricing/my-prices             // Get customer's price list
GET /api/pricing/:id                   // Get specific price list (admin)
POST /api/pricing                      // Create price list (admin)
PUT /api/pricing/:id                   // Update price list (admin)
POST /api/pricing/bulk-upload          // Bulk upload pricing
GET /api/pricing/calculate             // Calculate price for items
```

### Order Routes
```
POST /api/orders                       // Create order
GET /api/orders                        // List orders (filtered by user role)
GET /api/orders/:id                    // Get order details
PUT /api/orders/:id/approve            // Approve order
PUT /api/orders/:id/reject             // Reject order
PUT /api/orders/:id/assign-vendor      // Assign vendor (admin)
PUT /api/orders/:id/status             // Update order status
POST /api/orders/:id/documents         // Upload documents
```

### Admin Panel Routes
```
GET /api/admin/dashboard               // Dashboard stats
GET /api/admin/customers               // Customer management
GET /api/admin/orders                  // Order management
GET /api/admin/products                // Product management
GET /api/admin/pricing                 // Pricing management
GET /api/admin/users                   // User management
```

## Development Phases

### Phase 1A: Core Infrastructure (Week 1-2) ✅ COMPLETED
- [x] Project setup with Express.js and MongoDB
- [x] Authentication system with JWT
- [x] User and Customer models
- [x] Basic CRUD operations
- [x] Input validation middleware
- [x] Error handling middleware
- [x] API documentation setup

### Phase 1B: Customer Onboarding (Week 3-4) ✅ COMPLETED
- [x] Customer registration API
- [x] Onboarding workflow system
- [x] Location management
- [x] User role management
- [x] Bulk upload functionality
- [x] Email notifications

### Phase 1C: Product & Catalog Management (Week 5-6) ✅ COMPLETED
- [x] Product model and CRUD operations
- [x] Category management
- [x] Catalog assignment system
- [x] Customer-specific catalog views
- [x] Search and filtering
- [x] Image upload handling

### Phase 1D: Pricing System (Week 7-8) ✅ COMPLETED
- [x] Price list management
- [x] Customer-specific pricing
- [x] Location-based pricing
- [x] GST calculations
- [x] Bulk pricing upload
- [x] Price calculation API

### Phase 1E: Order Processing (Week 9-10) ✅ COMPLETED
- [x] Order creation and validation
- [x] Approval workflow system
- [x] Manual vendor assignment
- [x] Order status tracking
- [x] Document upload system
- [x] Email notifications

### Phase 1F: Admin Panel Backend (Week 11-12) ✅ COMPLETED
- [x] Admin dashboard APIs
- [x] Customer management panel
- [x] Order management system
- [x] Vendor assignment interface
- [x] Reporting and analytics
- [x] System monitoring

## Key Implementation Details

### Authentication & Authorization
```javascript
// JWT middleware for role-based access
const authorize = (roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    next();
  };
};
```

### Pricing Calculation Service
```javascript
const calculatePrice = async (customerId, productId, quantity, locationId) => {
  // 1. Get customer's price list
  // 2. Check for SKU-specific pricing
  // 3. Apply category-level pricing if no SKU pricing
  // 4. Apply location-specific adjustments
  // 5. Calculate GST
  // 6. Return final price
};
```

### Order Approval Workflow
```javascript
const processApproval = async (orderId, approverId, action, comments) => {
  // 1. Validate approver authority
  // 2. Check approval matrix (budget, location)
  // 3. Update approval status
  // 4. Send notifications
  // 5. Auto-proceed if all approvals complete
};
```

### File Upload Strategy
- Use Multer for handling multipart/form-data
- Store files in AWS S3 with CloudFront CDN
- Generate signed URLs for secure access
- Implement file type and size validation

### Error Handling
```javascript
// Global error handler
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});
```

### Database Indexing Strategy
```javascript
// Essential indexes for performance
Customer: { gstNumber: 1, email: 1 }
User: { email: 1, customerId: 1 }
Product: { sku: 1, 'category.id': 1 }
Order: { orderNumber: 1, customerId: 1, status: 1, createdAt: -1 }
PriceList: { customerId: 1, 'prices.productId': 1 }
```

## Security Considerations
- Input validation using Joi schemas
- Rate limiting on API endpoints
- CORS configuration
- Helmet.js for security headers
- Password hashing with bcrypt
- JWT token expiration and refresh
- File upload security (type, size limits)
- SQL injection prevention (MongoDB)
- XSS protection

## Testing Strategy
- Unit tests for services and utilities
- Integration tests for API endpoints
- Mock external dependencies
- Test data factories
- Coverage reporting with Istanbul

## Deployment Considerations
- Environment-based configuration
- Docker containerization
- PM2 for process management
- MongoDB Atlas for database
- AWS services for file storage
- CloudWatch for logging and monitoring
- CI/CD pipeline setup

## Performance Optimization
- Database query optimization
- Caching strategy (Redis for session data)
- Pagination for large datasets
- Async/await for non-blocking operations
- Connection pooling for MongoDB
- Image optimization and CDN usage

This plan provides a solid foundation for TradeNXT Phase 1 development with clear milestones, scalable architecture, and enterprise-grade features.