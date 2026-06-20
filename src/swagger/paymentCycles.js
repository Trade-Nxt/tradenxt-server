/**
 * @swagger
 * /api/v1/payment-cycles:
 *   get:
 *     tags: [Payment Cycles]
 *     summary: Get all payment cycles
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Payment cycles list
 *
 * /api/v1/payment-cycles/{id}:
 *   get:
 *     tags: [Payment Cycles]
 *     summary: Get payment cycle by ID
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
 *         description: Payment cycle details
 *
 * /api/v1/payment-cycles/{id}/pay:
 *   post:
 *     tags: [Payment Cycles]
 *     summary: Mark payment cycle as paid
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
 *               transactionId:
 *                 type: string
 *                 example: TXN-2025-00456
 *               paidAmount:
 *                 type: number
 *                 example: 75000
 *               notes:
 *                 type: string
 *                 example: NEFT payment completed
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Payment recorded
 */
