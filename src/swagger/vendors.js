/**
 * @swagger
 * /api/v1/vendors:
 *   get:
 *     tags: [Vendors]
 *     summary: Get all vendors
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendors list
 *   post:
 *     tags: [Vendors]
 *     summary: Create vendor
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               companyName:
 *                 type: string
 *                 example: Sharma Enterprises Pvt Ltd
 *               contactPerson:
 *                 type: string
 *                 example: '{"name":"Rajesh Sharma","email":"rajesh@sharma.com","phone":"+91-9876543210","designation":"Director"}'
 *               gstin:
 *                 type: string
 *                 example: 27AABCS5678G1ZQ
 *               pan:
 *                 type: string
 *                 example: AABCS5678G
 *               address:
 *                 type: string
 *                 example: '{"addressLine1":"45 Industrial Area","city":"Pune","state":"Maharashtra","pincode":"411001","country":"India"}'
 *               serviceableCities:
 *                 type: string
 *                 example: '["Mumbai","Pune","Bangalore"]'
 *               categories:
 *                 type: string
 *                 example: '["507f1f77bcf86cd799439011"]'
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               companyName: Sharma Enterprises Pvt Ltd
 *               contactPerson:
 *                 name: Rajesh Sharma
 *                 email: rajesh@sharma.com
 *                 phone: "+91-9876543210"
 *                 designation: Director
 *               gstin: 27AABCS5678G1ZQ
 *               pan: AABCS5678G
 *               address:
 *                 addressLine1: 45 Industrial Area
 *                 city: Pune
 *                 state: Maharashtra
 *                 pincode: "411001"
 *               serviceableCities: ["Mumbai", "Pune", "Bangalore"]
 *     responses:
 *       201:
 *         description: Vendor created
 *
 * /api/v1/vendors/stats:
 *   get:
 *     tags: [Vendors]
 *     summary: Get vendor stats
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor statistics
 *
 * /api/v1/vendors/{id}:
 *   get:
 *     tags: [Vendors]
 *     summary: Get vendor by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor details
 *   put:
 *     tags: [Vendors]
 *     summary: Update vendor
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               companyName:
 *                 type: string
 *                 example: Sharma Enterprises Updated
 *               isActive:
 *                 type: boolean
 *                 example: true
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               companyName: Sharma Enterprises Updated
 *               isActive: true
 *     responses:
 *       200:
 *         description: Vendor updated
 *   delete:
 *     tags: [Vendors]
 *     summary: Delete vendor
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor deleted
 *
 * /api/v1/vendors/{id}/credentials:
 *   get:
 *     tags: [Vendors]
 *     summary: Get vendor credentials
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor credentials
 *
 * /api/v1/vendors/{id}/set-password:
 *   post:
 *     tags: [Vendors]
 *     summary: Set vendor password
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               password:
 *                 type: string
 *                 example: Vendor@NewPass123
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               password: Vendor@NewPass123
 *     responses:
 *       200:
 *         description: Password set
 *
 * /api/v1/vendors/{id}/verify:
 *   post:
 *     tags: [Vendors]
 *     summary: Verify vendor
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor verified
 *
 * /api/v1/vendors/{id}/block:
 *   post:
 *     tags: [Vendors]
 *     summary: Block vendor
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor blocked
 *
 * /api/v1/vendors/{id}/documents:
 *   post:
 *     tags: [Vendors]
 *     summary: Upload vendor document
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               document:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Document uploaded
 *
 * /api/v1/vendors/{id}/mapping:
 *   get:
 *     tags: [Vendors]
 *     summary: Get vendor mapping
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor mapping
 *   put:
 *     tags: [Vendors]
 *     summary: Update vendor mapping
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               categories:
 *                 type: string
 *                 example: '[{"categoryId":"507f1f77bcf86cd799439011"}]'
 *               serviceableLocations:
 *                 type: string
 *                 example: '{"allIndia":true}'
 *               leadTimeDays:
 *                 type: number
 *                 example: 3
 *               minimumOrderValue:
 *                 type: number
 *                 example: 5000
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               categories:
 *                 - categoryId: 507f1f77bcf86cd799439011
 *               serviceableLocations:
 *                 allIndia: true
 *               leadTimeDays: 3
 *               minimumOrderValue: 5000
 *     responses:
 *       200:
 *         description: Mapping updated
 *
 * /api/v1/vendor-orders:
 *   get:
 *     tags: [Vendor Orders]
 *     summary: Get vendor orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           example: assigned
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 20
 *     responses:
 *       200:
 *         description: Vendor orders list
 *
 * /api/v1/vendor-orders/stats:
 *   get:
 *     tags: [Vendor Orders]
 *     summary: Get vendor order stats
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Order statistics
 *
 * /api/v1/vendor-orders/{id}:
 *   get:
 *     tags: [Vendor Orders]
 *     summary: Get vendor order by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Order details
 *
 * /api/v1/vendor-orders/{id}/acknowledge:
 *   post:
 *     tags: [Vendor Orders]
 *     summary: Acknowledge order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Order acknowledged
 *
 * /api/v1/vendor-orders/{id}/accept:
 *   post:
 *     tags: [Vendor Orders]
 *     summary: Accept order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               expectedDeliveryDate:
 *                 type: string
 *                 format: date
 *                 example: "2025-02-15"
 *               notes:
 *                 type: string
 *                 example: Will ship within 2 days
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               expectedDeliveryDate: "2025-02-15"
 *               notes: Will ship within 2 days
 *     responses:
 *       200:
 *         description: Order accepted
 *
 * /api/v1/vendor-orders/{id}/reject:
 *   post:
 *     tags: [Vendor Orders]
 *     summary: Reject order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               reason:
 *                 type: string
 *                 example: Out of stock for requested items
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               reason: Out of stock for requested items
 *     responses:
 *       200:
 *         description: Order rejected
 *
 * /api/v1/vendor-orders/{id}/status:
 *   put:
 *     tags: [Vendor Orders]
 *     summary: Update order status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 example: packing
 *               notes:
 *                 type: string
 *                 example: Items being packed
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               status: packing
 *               notes: Items being packed
 *     responses:
 *       200:
 *         description: Status updated
 *
 * /api/v1/vendor-orders/{id}/documents:
 *   post:
 *     tags: [Vendor Orders]
 *     summary: Upload document for vendor order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               document:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Document uploaded
 *
 * /api/v1/vendor-orders/{id}/dispatch:
 *   post:
 *     tags: [Vendor Orders]
 *     summary: Mark order dispatched
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Order dispatched
 *
 * /api/v1/vendor-orders/{id}/deliver:
 *   post:
 *     tags: [Vendor Orders]
 *     summary: Mark order delivered
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Order delivered
 *
 * /api/v1/shipments/track/{trackingNumber}:
 *   get:
 *     tags: [Shipments]
 *     summary: Track shipment (public)
 *     security: []
 *     parameters:
 *       - in: path
 *         name: trackingNumber
 *         required: true
 *         schema:
 *           type: string
 *           example: TRK-2025-001234
 *     responses:
 *       200:
 *         description: Shipment tracking info
 *
 * /api/v1/shipments:
 *   get:
 *     tags: [Shipments]
 *     summary: Get vendor shipments
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Shipments list
 *   post:
 *     tags: [Shipments]
 *     summary: Create shipment
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               vendorOrderId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *               trackingNumber:
 *                 type: string
 *                 example: TRK-2025-001234
 *               carrier:
 *                 type: string
 *                 example: BlueDart
 *               estimatedDelivery:
 *                 type: string
 *                 format: date
 *                 example: "2025-02-20"
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               vendorOrderId: 507f1f77bcf86cd799439011
 *               trackingNumber: TRK-2025-001234
 *               carrier: BlueDart
 *               estimatedDelivery: "2025-02-20"
 *     responses:
 *       201:
 *         description: Shipment created
 *
 * /api/v1/shipments/{id}/deliver:
 *   post:
 *     tags: [Shipments]
 *     summary: Mark shipment delivered
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               receiverSignature:
 *                 type: string
 *                 format: binary
 *               deliveryPhoto:
 *                 type: string
 *                 format: binary
 *               receiverName:
 *                 type: string
 *                 example: Amit Kumar
 *     responses:
 *       200:
 *         description: Shipment delivered
 *
 * /api/v1/routing/auto-assign/{orderId}:
 *   post:
 *     tags: [Routing]
 *     summary: Auto-assign vendor to order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor auto-assigned
 *
 * /api/v1/routing/manual-assign/{orderId}:
 *   post:
 *     tags: [Routing]
 *     summary: Manual assign vendor
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               vendorId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439022
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               vendorId: 507f1f77bcf86cd799439022
 *     responses:
 *       200:
 *         description: Vendor manually assigned
 *
 * /api/v1/routing/eligible-vendors/{orderId}:
 *   get:
 *     tags: [Routing]
 *     summary: Get eligible vendors for order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Eligible vendors
 *
 * /api/v1/routing/vendor-capacity/{vendorId}:
 *   get:
 *     tags: [Routing]
 *     summary: Check vendor capacity
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Vendor capacity
 *
 * /api/v1/vendor-comparison:
 *   get:
 *     tags: [Vendor Comparison]
 *     summary: Compare vendors for a product
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: productId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *       - in: query
 *         name: city
 *         schema:
 *           type: string
 *           example: Mumbai
 *       - in: query
 *         name: quantity
 *         schema:
 *           type: number
 *           example: 100
 *     responses:
 *       200:
 *         description: Vendor comparison result
 *
 * /api/v1/vendor-comparison/order:
 *   post:
 *     tags: [Vendor Comparison]
 *     summary: Compare vendors for an order
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               items:
 *                 type: string
 *                 example: '[{"productId":"507f1f77bcf86cd799439011","quantity":50}]'
 *               city:
 *                 type: string
 *                 example: Mumbai
 *               state:
 *                 type: string
 *                 example: Maharashtra
 *               pincode:
 *                 type: string
 *                 example: "400001"
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               items:
 *                 - productId: 507f1f77bcf86cd799439011
 *                   quantity: 50
 *               city: Mumbai
 *               state: Maharashtra
 *               pincode: "400001"
 *     responses:
 *       200:
 *         description: Order-level vendor comparison
 */
