/**
 * @swagger
 * /api/v1/invoices/generate/{orderId}:
 *   post:
 *     tags: [Invoices]
 *     summary: Generate invoice from order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Invoice generated
 *
 * /api/v1/invoices/generate-combined:
 *   post:
 *     tags: [Invoices]
 *     summary: Generate combined invoice from challans
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               challanIds:
 *                 type: string
 *                 description: JSON array of challan IDs
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Combined invoice generated
 *
 * /api/v1/invoices:
 *   get:
 *     tags: [Invoices]
 *     summary: Get all invoices
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Invoices list
 *
 * /api/v1/invoices/{id}:
 *   get:
 *     tags: [Invoices]
 *     summary: Get invoice by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Invoice details
 *
 * /api/v1/invoices/{id}/challans:
 *   get:
 *     tags: [Invoices]
 *     summary: Get challans for invoice
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Invoice challans
 *
 * /api/v1/invoices/order/{orderId}:
 *   get:
 *     tags: [Invoices]
 *     summary: Get invoice by order ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Invoice for order
 *
 * /api/v1/invoices/customer/{customerId}:
 *   get:
 *     tags: [Invoices]
 *     summary: Get customer invoices
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Customer invoices
 *
 * /api/v1/invoices/{id}/status:
 *   patch:
 *     tags: [Invoices]
 *     summary: Update invoice status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Status updated
 *
 * /api/v1/invoices/{id}/three-way-match:
 *   get:
 *     tags: [Invoices]
 *     summary: Get 3-way match result
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: 3-way match result
 *   post:
 *     tags: [Invoices]
 *     summary: Perform 3-way match
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: 3-way match performed
 */

/**
 * @swagger
 * /api/v1/challans/number/{challanNumber}:
 *   get:
 *     tags: [Delivery Challans]
 *     summary: Get challan by number
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: challanNumber
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Challan details
 *
 * /api/v1/challans:
 *   get:
 *     tags: [Delivery Challans]
 *     summary: Get all challans
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Challans list
 *
 * /api/v1/challans/{id}:
 *   get:
 *     tags: [Delivery Challans]
 *     summary: Get challan by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Challan details
 *
 * /api/v1/challans/{id}/cancel:
 *   patch:
 *     tags: [Delivery Challans]
 *     summary: Cancel challan
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Challan cancelled
 */

/**
 * @swagger
 * /api/v1/pricing:
 *   get:
 *     tags: [Pricing / Catalog Entries]
 *     summary: Get all catalog entries
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *       - in: query
 *         name: productId
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Catalog entries
 *   post:
 *     tags: [Pricing / Catalog Entries]
 *     summary: Create catalog entry
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               customerId:
 *                 type: string
 *               productId:
 *                 type: string
 *               sellingPrice:
 *                 type: number
 *               isActive:
 *                 type: boolean
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Entry created
 *
 * /api/v1/pricing/{id}:
 *   get:
 *     tags: [Pricing / Catalog Entries]
 *     summary: Get catalog entry by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Entry details
 *   put:
 *     tags: [Pricing / Catalog Entries]
 *     summary: Update catalog entry
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               sellingPrice:
 *                 type: number
 *               isActive:
 *                 type: boolean
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Entry updated
 *   delete:
 *     tags: [Pricing / Catalog Entries]
 *     summary: Delete catalog entry
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Entry deleted
 *
 * /api/v1/pricing/{id}/toggle:
 *   patch:
 *     tags: [Pricing / Catalog Entries]
 *     summary: Toggle catalog entry activation
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Toggled
 */

/**
 * @swagger
 * /api/v1/catalog/products:
 *   get:
 *     tags: [Customer Catalog]
 *     summary: Get customer catalog products
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Catalog products
 *
 * /api/v1/catalog/categories:
 *   get:
 *     tags: [Customer Catalog]
 *     summary: Get customer catalog categories
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Catalog categories
 */

/**
 * @swagger
 * /api/v1/hsn/lookup:
 *   get:
 *     tags: [HSN]
 *     summary: Lookup HSN code
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: code
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: HSN lookup result
 *
 * /api/v1/hsn/search:
 *   get:
 *     tags: [HSN]
 *     summary: Search HSN codes
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: HSN search results
 *
 * /api/v1/hsn:
 *   get:
 *     tags: [HSN]
 *     summary: Get all HSN codes
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: HSN codes list
 *   post:
 *     tags: [HSN]
 *     summary: Create HSN code
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               code:
 *                 type: string
 *               description:
 *                 type: string
 *               gstRate:
 *                 type: number
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: HSN created
 *
 * /api/v1/hsn/{id}:
 *   patch:
 *     tags: [HSN]
 *     summary: Update HSN code
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               description:
 *                 type: string
 *               gstRate:
 *                 type: number
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: HSN updated
 */

/**
 * @swagger
 * /api/v1/admin/dashboard:
 *   get:
 *     tags: [Admin]
 *     summary: Get admin dashboard
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard data
 *
 * /api/v1/admin/analytics/customers:
 *   get:
 *     tags: [Admin]
 *     summary: Customer analytics
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Customer analytics
 *
 * /api/v1/admin/analytics/orders:
 *   get:
 *     tags: [Admin]
 *     summary: Order analytics
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Order analytics
 *
 * /api/v1/admin/analytics/products:
 *   get:
 *     tags: [Admin]
 *     summary: Product analytics
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Product analytics
 *
 * /api/v1/admin/system/health:
 *   get:
 *     tags: [Admin]
 *     summary: System health check
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: System health
 *
 * /api/v1/admin/bulk-operations:
 *   post:
 *     tags: [Admin]
 *     summary: Bulk operations
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               operation:
 *                 type: string
 *               data:
 *                 type: string
 *                 description: JSON data
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Operation result
 */

/**
 * @swagger
 * /api/v1/reports/sales:
 *   get:
 *     tags: [Reports]
 *     summary: Sales report
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Sales report
 *
 * /api/v1/reports/customers:
 *   get:
 *     tags: [Reports]
 *     summary: Customer report
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Customer report
 *
 * /api/v1/reports/inventory:
 *   get:
 *     tags: [Reports]
 *     summary: Inventory report
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Inventory report
 *
 * /api/v1/reports/order-status:
 *   get:
 *     tags: [Reports]
 *     summary: Order status report
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Order status report
 */

/**
 * @swagger
 * /api/v1/notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: Get notifications
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notifications list
 *
 * /api/v1/notifications/{id}/read:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark notification as read
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Marked as read
 *
 * /api/v1/notifications/read-all:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark all notifications as read
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All marked as read
 */

/**
 * @swagger
 * /api/v1/combined-upload/excel-upload:
 *   post:
 *     tags: [Combined Upload]
 *     summary: Combined Excel upload (categories + products)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Upload result
 *
 * /api/v1/combined-upload/excel-template:
 *   get:
 *     tags: [Combined Upload]
 *     summary: Download combined Excel template
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Excel template
 */
