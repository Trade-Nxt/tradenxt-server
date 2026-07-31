/**
 * @swagger
 * /api/v1/vendor-rate-cards/my-rate-cards:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get my rate cards (vendor, read-only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, inactive]
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *     responses:
 *       200:
 *         description: Vendor's rate cards (set by TradeNXT admin)
 *
 * /api/v1/vendor-rate-cards/stats:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get rate card stats (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Rate card statistics including expiringSoon count
 *
 * /api/v1/vendor-rate-cards/price-lookup:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Price lookup for a vendor + product (admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: vendorId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *       - in: query
 *         name: productId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439012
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
 *     parameters:
 *       - in: query
 *         name: vendorId
 *         schema:
 *           type: string
 *       - in: query
 *         name: productId
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, inactive]
 *       - in: query
 *         name: expired
 *         schema:
 *           type: string
 *           enum: ['true', 'false']
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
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
 *         application/json:
 *           schema:
 *             type: object
 *             required: [vendorId, productId, basePrice, validFrom, validTo]
 *             example:
 *               vendorId: 507f1f77bcf86cd799439011
 *               productId: 507f1f77bcf86cd799439012
 *               basePrice: 220
 *               unit: pcs
 *               hsnCode: "4820"
 *               gstRate: 18
 *               moq: 1
 *               leadTimeDays: 7
 *               validFrom: "2025-01-01"
 *               validTo: "2025-12-31"
 *               notes: "Negotiated price for Q1"
 *     responses:
 *       201:
 *         description: Rate card created and active immediately
 *
 * /api/v1/vendor-rate-cards/{id}:
 *   get:
 *     tags: [Vendor Rate Cards]
 *     summary: Get rate card by ID (admin)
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
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               basePrice: 230
 *               validTo: "2026-06-30"
 *               notes: "Updated after renegotiation"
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
 *     responses:
 *       200:
 *         description: Rate card deleted
 *
 * /api/v1/vendor-rate-cards/{id}/deactivate:
 *   patch:
 *     tags: [Vendor Rate Cards]
 *     summary: Deactivate rate card (admin)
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
 *         description: Rate card deactivated
 */
