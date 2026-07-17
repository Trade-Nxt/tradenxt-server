/**
 * @swagger
 * /api/v1/orders:
 *   get:
 *     tags: [Orders]
 *     summary: Get all orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 10
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           example: approved
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *       - in: query
 *         name: branchId
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439012
 *     responses:
 *       200:
 *         description: Orders list
 *   post:
 *     tags: [Orders]
 *     summary: Create order (catalogue or adhoc with image)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               orderType:
 *                 type: string
 *                 enum: [catalogue, adhoc]
 *                 example: catalogue
 *               items:
 *                 type: string
 *                 example: '[{"productId":"507f1f77bcf86cd799439011","quantity":5}]'
 *               deliveryAddress:
 *                 type: string
 *                 example: '{"street":"123 MG Road","city":"Mumbai","state":"Maharashtra","pincode":"400001"}'
 *               notes:
 *                 type: string
 *                 example: Please deliver before 5pm
 *               referenceImage:
 *                 type: string
 *                 format: binary
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               orderType: catalogue
 *               items:
 *                 - productId: 507f1f77bcf86cd799439011
 *                   quantity: 5
 *               deliveryAddress:
 *                 street: 123 MG Road
 *                 city: Mumbai
 *                 state: Maharashtra
 *                 pincode: "400001"
 *               notes: Please deliver before 5pm
 *     responses:
 *       201:
 *         description: Order created
 *
 * /api/v1/orders/validate-cart:
 *   post:
 *     tags: [Orders]
 *     summary: Validate cart items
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
 *                 example: '[{"productId":"507f1f77bcf86cd799439011","quantity":3}]'
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               items:
 *                 - productId: 507f1f77bcf86cd799439011
 *                   quantity: 3
 *     responses:
 *       200:
 *         description: Cart validated
 *
 * /api/v1/orders/pending-approval:
 *   get:
 *     tags: [Orders]
 *     summary: Get pending approval orders
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Pending orders
 *
 * /api/v1/orders/{id}:
 *   get:
 *     tags: [Orders]
 *     summary: Get order by ID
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
 *   delete:
 *     tags: [Orders]
 *     summary: Cancel order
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
 *                 example: Changed requirements
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               reason: Changed requirements
 *     responses:
 *       200:
 *         description: Order cancelled
 *
 * /api/v1/orders/{id}/approve:
 *   post:
 *     tags: [Orders]
 *     summary: Approve order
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
 *               notes:
 *                 type: string
 *                 example: Approved for procurement
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               notes: Approved for procurement
 *     responses:
 *       200:
 *         description: Order approved
 *
 * /api/v1/orders/{id}/reject:
 *   post:
 *     tags: [Orders]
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
 *                 example: Budget exceeded for this quarter
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               reason: Budget exceeded for this quarter
 *     responses:
 *       200:
 *         description: Order rejected
 *
 * /api/v1/orders/{id}/quote-price:
 *   patch:
 *     tags: [Orders]
 *     summary: Quote price for adhoc order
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
 *               quotedPrice:
 *                 type: number
 *                 example: 1500
 *               notes:
 *                 type: string
 *                 example: Best price from vendor
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               quotedPrice: 1500
 *               notes: Best price from vendor
 *     responses:
 *       200:
 *         description: Price quoted
 *
 * /api/v1/orders/{id}/approve-quote:
 *   post:
 *     tags: [Orders]
 *     summary: Approve or reject quote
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
 *               action:
 *                 type: string
 *                 enum: [approve, reject]
 *                 example: approve
 *               notes:
 *                 type: string
 *                 example: Price is acceptable
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               action: approve
 *               notes: Price is acceptable
 *     responses:
 *       200:
 *         description: Quote processed
 *
 * /api/v1/orders/{id}/status:
 *   put:
 *     tags: [Orders]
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
 *                 example: processing
 *               notes:
 *                 type: string
 *                 example: Vendor confirmed, processing started
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               status: processing
 *               notes: Vendor confirmed, processing started
 *     responses:
 *       200:
 *         description: Status updated
 *
 * /api/v1/orders/{id}/assign-vendor:
 *   post:
 *     tags: [Orders]
 *     summary: Assign vendor to order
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
 *               vendorId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439022
 *               notes:
 *                 type: string
 *                 example: Assigned based on location proximity
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               vendorId: 507f1f77bcf86cd799439022
 *               notes: Assigned based on location proximity
 *     responses:
 *       200:
 *         description: Vendor assigned
 *
 * /api/v1/orders/{id}/documents:
 *   post:
 *     tags: [Orders]
 *     summary: Upload order document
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
 * /api/v1/orders/{id}/delivery-proof:
 *   get:
 *     tags: [Orders]
 *     summary: Get delivery proof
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
 *         description: Delivery proof
 *   post:
 *     tags: [Orders]
 *     summary: Upload delivery proof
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
 *               image:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Proof uploaded
 *
 * /api/v1/orders/{id}/adhoc-image:
 *   post:
 *     tags: [Orders]
 *     summary: Upload adhoc reference image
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
 *               referenceImage:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Image uploaded
 */

/**
 * @swagger
 * /api/v1/budgets/allocate-branch:
 *   post:
 *     tags: [Budgets]
 *     summary: Allocate budget to branch
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               branchId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439012
 *               amount:
 *                 type: number
 *                 example: 100000
 *               period:
 *                 type: string
 *                 example: monthly
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               branchId: 507f1f77bcf86cd799439012
 *               amount: 100000
 *               period: monthly
 *     responses:
 *       200:
 *         description: Budget allocated
 *
 * /api/v1/budgets/main:
 *   get:
 *     tags: [Budgets]
 *     summary: Get main budget
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Main budget
 *
 * /api/v1/budgets/overview:
 *   get:
 *     tags: [Budgets]
 *     summary: Get budget overview
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Budget overview
 *
 * /api/v1/budgets/branch:
 *   get:
 *     tags: [Budgets]
 *     summary: Get my branch budget (branch admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Branch budget
 *
 * /api/v1/budgets/branch/{branchId}:
 *   get:
 *     tags: [Budgets]
 *     summary: Get branch budget by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439012
 *     responses:
 *       200:
 *         description: Branch budget
 *   put:
 *     tags: [Budgets]
 *     summary: Update branch budget
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439012
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               amount:
 *                 type: number
 *                 example: 150000
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               amount: 150000
 *     responses:
 *       200:
 *         description: Budget updated
 *
 * /api/v1/budget-requests:
 *   get:
 *     tags: [Budgets]
 *     summary: Get budget enhancement requests
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Budget requests
 *   post:
 *     tags: [Budgets]
 *     summary: Create budget enhancement request
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               requestedAmount:
 *                 type: number
 *                 example: 50000
 *               reason:
 *                 type: string
 *                 example: New project requirement for Q4 office setup
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               requestedAmount: 50000
 *               reason: New project requirement for Q4 office setup
 *     responses:
 *       201:
 *         description: Request created
 *
 * /api/v1/budget-requests/{requestId}/review:
 *   put:
 *     tags: [Budgets]
 *     summary: Review budget enhancement request
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestId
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
 *               action:
 *                 type: string
 *                 enum: [approve, reject]
 *                 example: approve
 *               approvedAmount:
 *                 type: number
 *                 example: 40000
 *               notes:
 *                 type: string
 *                 example: Partially approved
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               action: approve
 *               approvedAmount: 40000
 *               notes: Partially approved
 *     responses:
 *       200:
 *         description: Request reviewed
 */
