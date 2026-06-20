/**
 * @swagger
 * /api/v1/invoice-settings:
 *   get:
 *     tags: [Invoice Settings]
 *     summary: Get all invoice settings
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Invoice settings list
 *   post:
 *     tags: [Invoice Settings]
 *     summary: Create/update invoice setting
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
 *               vendorId:
 *                 type: string
 *               paymentTerms:
 *                 type: string
 *                 enum: [Immediate, Net 15, Net 30, Net 45, Net 60]
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Setting saved
 *
 * /api/v1/invoice-settings/vendors/{customerId}:
 *   get:
 *     tags: [Invoice Settings]
 *     summary: Get vendors for customer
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
 *         description: Vendors list for customer
 *
 * /api/v1/invoice-settings/lookup:
 *   get:
 *     tags: [Invoice Settings]
 *     summary: Lookup invoice setting
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *       - in: query
 *         name: vendorId
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Lookup result
 *
 * /api/v1/invoice-settings/check-batch:
 *   post:
 *     tags: [Invoice Settings]
 *     summary: Check batch of invoice settings
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               pairs:
 *                 type: string
 *                 description: JSON array of {customerId, vendorId}
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Batch check result
 *
 * /api/v1/invoice-settings/{id}:
 *   delete:
 *     tags: [Invoice Settings]
 *     summary: Delete invoice setting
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
 *         description: Setting deleted
 */
