/**
 * @swagger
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
 *       - in: query
 *         name: city
 *         schema:
 *           type: string
 *       - in: query
 *         name: quantity
 *         schema:
 *           type: number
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
 *                 description: JSON array [{productId, quantity}]
 *               city:
 *                 type: string
 *               state:
 *                 type: string
 *               pincode:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     productId:
 *                       type: string
 *                     quantity:
 *                       type: number
 *               city:
 *                 type: string
 *               state:
 *                 type: string
 *               pincode:
 *                 type: string
 *     responses:
 *       200:
 *         description: Order-level vendor comparison
 */
