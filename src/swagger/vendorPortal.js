/**
 * @swagger
 * /api/v1/vendor/purchase-orders:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get purchase orders (vendor)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [accepted, packing, dispatched, delivered]
 *     responses:
 *       200:
 *         description: Purchase orders list
 *
 * /api/v1/vendor/orders:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get vendor orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: slaStatus
 *         schema:
 *           type: string
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Vendor orders
 *
 * /api/v1/vendor/orders/{id}:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get vendor order by ID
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
 *         description: Order details
 *
 * /api/v1/vendor/orders/{id}/purchase-order:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get purchase order for vendor order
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
 *         description: Purchase order details
 *
 * /api/v1/vendor/orders/{id}/acknowledge:
 *   post:
 *     tags: [Vendor Portal]
 *     summary: Acknowledge order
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
 *         description: Order acknowledged
 *
 * /api/v1/vendor/orders/{id}/accept:
 *   post:
 *     tags: [Vendor Portal]
 *     summary: Accept order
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
 *               expectedDeliveryDate:
 *                 type: string
 *                 format: date
 *               notes:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Order accepted
 *
 * /api/v1/vendor/orders/{id}/reject:
 *   post:
 *     tags: [Vendor Portal]
 *     summary: Reject order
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
 *               reason:
 *                 type: string
 *               details:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Order rejected
 *
 * /api/v1/vendor/orders/{id}/status:
 *   put:
 *     tags: [Vendor Portal]
 *     summary: Update order status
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
 *               notes:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Status updated
 *
 * /api/v1/vendor/orders/{id}/delivery-proof:
 *   post:
 *     tags: [Vendor Portal]
 *     summary: Upload delivery proof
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
 *               image:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Proof uploaded
 *
 * /api/v1/vendor/orders/{id}/documents:
 *   post:
 *     tags: [Vendor Portal]
 *     summary: Upload document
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
 *               document:
 *                 type: string
 *                 format: binary
 *               type:
 *                 type: string
 *     responses:
 *       200:
 *         description: Document uploaded
 *
 * /api/v1/vendor/orders/{id}/invoice:
 *   post:
 *     tags: [Vendor Portal]
 *     summary: Create invoice for order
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
 *               paymentTerms:
 *                 type: string
 *               notes:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Invoice created
 *
 * /api/v1/vendor/profile:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get vendor profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor profile
 *   patch:
 *     tags: [Vendor Portal]
 *     summary: Update vendor profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               contactPerson:
 *                 type: string
 *                 description: JSON object
 *               secondaryContact:
 *                 type: string
 *                 description: JSON object
 *               warehouseAddress:
 *                 type: string
 *                 description: JSON object
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Profile updated
 *
 * /api/v1/vendor/dashboard-stats:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get dashboard stats
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard statistics
 *
 * /api/v1/vendor/performance:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get performance metrics
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Performance data
 *
 * /api/v1/vendor/performance-metrics:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get performance metrics (alias)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Performance metrics
 *
 * /api/v1/vendor/invoices:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get vendor invoices
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Invoices list
 *
 * /api/v1/vendor/invoices/{id}:
 *   get:
 *     tags: [Vendor Portal]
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
 * /api/v1/vendor/payments:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get payments
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Payments list
 *
 * /api/v1/vendor/shipments:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get vendor shipments
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Shipments list
 *
 * /api/v1/vendor/shipments/track/{trackingNumber}:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Track shipment
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackingNumber
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Shipment tracking
 *
 * /api/v1/vendor/shipments/{id}:
 *   get:
 *     tags: [Vendor Portal]
 *     summary: Get shipment by ID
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
 *         description: Shipment details
 */
