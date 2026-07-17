/**
 * @swagger
 * /api/v1/vendor-rate-contracts/stats:
 *   get:
 *     tags: [Vendor Rate Contracts]
 *     summary: Get rate contract stats
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Rate contract statistics
 *
 * /api/v1/vendor-rate-contracts/price-lookup:
 *   get:
 *     tags: [Vendor Rate Contracts]
 *     summary: Price lookup from contracts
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
 *           example: 100
 *     responses:
 *       200:
 *         description: Price lookup result
 *
 * /api/v1/vendor-rate-contracts/check-expiry:
 *   post:
 *     tags: [Vendor Rate Contracts]
 *     summary: Check contract expiry
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               daysAhead:
 *                 type: number
 *                 example: 30
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Expiry check result
 *
 * /api/v1/vendor-rate-contracts:
 *   get:
 *     tags: [Vendor Rate Contracts]
 *     summary: Get all rate contracts
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Rate contracts list
 *   post:
 *     tags: [Vendor Rate Contracts]
 *     summary: Create rate contract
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
 *               contractName:
 *                 type: string
 *                 example: Annual Supply Contract 2025
 *               validFrom:
 *                 type: string
 *                 format: date
 *                 example: "2025-01-01"
 *               validTo:
 *                 type: string
 *                 format: date
 *                 example: "2025-12-31"
 *               items:
 *                 type: string
 *                 description: JSON array of contract items
 *                 example: '[{"productId":"507f1f77bcf86cd799439012","unitPrice":200,"minQty":10}]'
 *               terms:
 *                 type: string
 *                 example: Net 30 payment terms
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Contract created
 *
 * /api/v1/vendor-rate-contracts/{id}:
 *   get:
 *     tags: [Vendor Rate Contracts]
 *     summary: Get rate contract by ID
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
 *         description: Contract details
 *   put:
 *     tags: [Vendor Rate Contracts]
 *     summary: Update rate contract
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
 *               contractName:
 *                 type: string
 *               validFrom:
 *                 type: string
 *                 format: date
 *               validTo:
 *                 type: string
 *                 format: date
 *               items:
 *                 type: string
 *                 description: JSON array
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contract updated
 *   delete:
 *     tags: [Vendor Rate Contracts]
 *     summary: Delete rate contract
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
 *         description: Contract deleted
 *
 * /api/v1/vendor-rate-contracts/{id}/approve:
 *   post:
 *     tags: [Vendor Rate Contracts]
 *     summary: Approve rate contract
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
 *         description: Contract approved
 *
 * /api/v1/vendor-rate-contracts/{id}/terminate:
 *   post:
 *     tags: [Vendor Rate Contracts]
 *     summary: Terminate rate contract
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
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contract terminated
 *
 * /api/v1/vendor-rate-contracts/{id}/revise:
 *   post:
 *     tags: [Vendor Rate Contracts]
 *     summary: Revise rate contract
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
 *               items:
 *                 type: string
 *                 description: JSON array of revised items
 *               notes:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contract revised
 */
