/**
 * @swagger
 * /api/v1/vendor-rate-cards/my-rate-cards:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get my rate cards (vendor)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor's rate cards
 *
 * /api/v1/vendor-rate-cards/vendor-create:
 *   post:
 *     tags: [Vendor Rate Cards]
 *     summary: Create rate card (vendor)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               productId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *               categoryId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439012
 *               unitPrice:
 *                 type: number
 *                 example: 245
 *               minQuantity:
 *                 type: number
 *                 example: 10
 *               maxQuantity:
 *                 type: number
 *                 example: 500
 *               validFrom:
 *                 type: string
 *                 format: date
 *                 example: "2025-01-01"
 *               validTo:
 *                 type: string
 *                 format: date
 *                 example: "2025-12-31"
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               productId: 507f1f77bcf86cd799439011
 *               categoryId: 507f1f77bcf86cd799439012
 *               unitPrice: 245
 *               minQuantity: 10
 *               maxQuantity: 500
 *               validFrom: "2025-01-01"
 *               validTo: "2025-12-31"
 *     responses:
 *       201:
 *         description: Rate card created
 *
 * /api/v1/vendor-rate-cards/pending-approvals:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get pending approvals
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Pending approvals list
 *
 * /api/v1/vendor-rate-cards/{id}/approve:
 *   patch:
 *     tags: [Vendor Rate Cards]
 *     summary: Approve rate card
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
 *         description: Rate card approved
 *
 * /api/v1/vendor-rate-cards/{id}/reject:
 *   patch:
 *     tags: [Vendor Rate Cards]
 *     summary: Reject rate card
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
 *                 example: Price too high compared to market rate
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               reason: Price too high compared to market rate
 *     responses:
 *       200:
 *         description: Rate card rejected
 *
 * /api/v1/vendor-rate-cards/stats:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get rate card stats
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Rate card statistics
 *
 * /api/v1/vendor-rate-cards/price-lookup:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Price lookup
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: vendorId
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *       - in: query
 *         name: productId
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439012
 *       - in: query
 *         name: quantity
 *         schema:
 *           type: number
 *           example: 50
 *     responses:
 *       200:
 *         description: Price lookup result
 *
 * /api/v1/vendor-rate-cards:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get all rate cards (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All rate cards
 *   post:
 *     tags: [Vendor Rate Cards]
 *     summary: Create rate card (admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               vendorId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *               productId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439012
 *               unitPrice:
 *                 type: number
 *                 example: 220
 *               minQuantity:
 *                 type: number
 *                 example: 5
 *               maxQuantity:
 *                 type: number
 *                 example: 1000
 *               validFrom:
 *                 type: string
 *                 format: date
 *                 example: "2025-01-01"
 *               validTo:
 *                 type: string
 *                 format: date
 *                 example: "2025-06-30"
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               vendorId: 507f1f77bcf86cd799439011
 *               productId: 507f1f77bcf86cd799439012
 *               unitPrice: 220
 *               minQuantity: 5
 *               maxQuantity: 1000
 *               validFrom: "2025-01-01"
 *               validTo: "2025-06-30"
 *     responses:
 *       201:
 *         description: Rate card created
 *
 * /api/v1/vendor-rate-cards/{id}:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get rate card by ID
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
 *         description: Rate card details
 *   put:
 *     tags: [Vendor Rate Cards]
 *     summary: Update rate card (admin)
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
 *               unitPrice:
 *                 type: number
 *                 example: 230
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               unitPrice: 230
 *     responses:
 *       200:
 *         description: Rate card updated
 *   delete:
 *     tags: [Vendor Rate Cards]
 *     summary: Delete rate card (admin)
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
 *         description: Rate card deleted
 */
