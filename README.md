# TradeNXT Backend API

Complete B2B e-commerce platform backend with enterprise features.

## Features

- **Authentication & Authorization** - JWT-based with role management
- **Customer Management** - Enterprise onboarding with multi-location support
- **Product Catalog** - Hierarchical categories with customer-specific catalogs
- **Dynamic Pricing** - Multi-tier pricing with volume discounts
- **Order Processing** - Complete workflow with approval system
- **Admin Panel** - Comprehensive dashboard and analytics

## Quick Start

### Prerequisites
- Node.js 20+
- MongoDB 7.0+
- Redis (optional, for caching)

### Installation

```bash
# Clone repository
git clone <repository-url>
cd tradenxt-server

# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your configuration

# Seed demo data
npm run seed

# Start development server
npm run dev
```

### Demo Data

The seed script creates:
- **Admin Users**: admin@tradenxt.com / Admin123!
- **Customer Users**: rajesh@abcmfg.com / Customer123!
- **Sample Products**: Electronics, Industrial equipment
- **Price Lists**: Customer-specific pricing
- **Orders**: Sample order data

### API Testing

Import the Postman collection: `TradeNXT_API_Collection.postman_collection.json`

Base URL: `http://localhost:3000/api/v1`

## API Endpoints

### Authentication
- `POST /auth/login` - User login
- `GET /auth/me` - Current user info
- `POST /auth/logout` - Logout

### Customers
- `GET /customers` - List customers
- `POST /customers` - Create customer
- `GET /customers/:id` - Customer details
- `POST /customers/:id/locations` - Add location

### Products & Categories
- `GET /categories` - List categories
- `GET /categories/tree` - Category hierarchy
- `GET /products` - List products
- `GET /products/search` - Search products

### Pricing
- `POST /pricing/calculate` - Calculate pricing
- `GET /pricing/my-prices` - Customer prices
- `POST /pricing` - Create price list (admin)

### Orders
- `POST /orders` - Create order
- `GET /orders` - List orders
- `POST /orders/:id/approve` - Approve order
- `POST /orders/:id/assign-vendor` - Assign vendor

### Admin Panel
- `GET /admin/dashboard` - Dashboard metrics
- `GET /admin/analytics/customers` - Customer analytics
- `GET /admin/analytics/orders` - Order analytics
- `GET /admin/system/health` - System health

### Reports
- `GET /reports/sales` - Sales report
- `GET /reports/customers` - Customer report
- `GET /reports/inventory` - Inventory report

## Architecture

### Database Models
- **User** - Authentication and role management
- **Customer** - Enterprise customer data
- **Category** - Hierarchical product categories
- **Product** - Product catalog with specifications
- **PriceList** - Customer-specific pricing
- **Catalog** - Personalized product catalogs
- **Order** - Complete order lifecycle

### Key Services
- **PricingEngine** - Multi-tier pricing calculations
- **BudgetService** - Budget validation and tracking
- **ApprovalService** - Order approval workflows
- **ReportService** - Business intelligence reports

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch
```

## Deployment

### Environment Variables
```env
NODE_ENV=production
PORT=3000
MONGODB_URI=mongodb://localhost:27017/tradenxt
JWT_SECRET=your-jwt-secret
JWT_REFRESH_SECRET=your-refresh-secret
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
AWS_S3_BUCKET=your-s3-bucket
EMAIL_FROM=noreply@tradenxt.com
```

### Production Setup
1. Setup MongoDB cluster
2. Configure AWS S3 for file storage
3. Setup AWS SES for emails
4. Configure environment variables
5. Deploy with PM2 or Docker

## License

MIT License