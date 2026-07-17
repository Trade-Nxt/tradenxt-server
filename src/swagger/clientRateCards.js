/**
 * @swagger
 * /api/v1/client-rate-cards/my-rate-cards:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Get my rate cards (central/branch admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Client's rate cards
 *
 * /api/v1/client-rate-cards/my-rate-cards/{id}:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Get my rate card by ID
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
 *
 * /api/v1/client-rate-cards/my-price-lookup:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Client price lookup
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: productId
 *         schema:
 *           type: string
 *       - in: query
 *         name: quantity
 *         schema:
 *           type: number
 *     responses:
 *       200:
 *         description: Price lookup result
 *
 * /api/v1/client-rate-cards/stats:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Get client rate card stats
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistics
 *
 * /api/v1/client-rate-cards/price-lookup:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Admin price lookup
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
 *       - in: query
 *         name: quantity
 *         schema:
 *           type: number
 *     responses:
 *       200:
 *         description: Price lookup result
 *
 * /api/v1/client-rate-cards/bulk:
 *   post:
 *     tags: [Client Rate Cards]
 *     summary: Bulk create client rate cards
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               rateCards:
 *                 type: string
 *                 description: JSON array of rate cards
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rateCards:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       201:
 *         description: Rate cards created
 *
 * /api/v1/client-rate-cards:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Get all client rate cards (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All client rate cards
 *   post:
 *     tags: [Client Rate Cards]
 *     summary: Create client rate card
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
 *               categoryId:
 *                 type: string
 *               unitPrice:
 *                 type: number
 *               minQuantity:
 *                 type: number
 *               maxQuantity:
 *                 type: number
 *               validFrom:
 *                 type: string
 *                 format: date
 *               validTo:
 *                 type: string
 *                 format: date
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Rate card created
 *
 * /api/v1/client-rate-cards/{id}:
 *   get:
 *     tags: [Client Rate Cards]
 *     summary: Get client rate card by ID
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
 *     tags: [Client Rate Cards]
 *     summary: Update client rate card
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
 *               unitPrice:
 *                 type: number
 *               minQuantity:
 *                 type: number
 *               maxQuantity:
 *                 type: number
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Rate card updated
 *   delete:
 *     tags: [Client Rate Cards]
 *     summary: Delete client rate card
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
 * /api/v1/client-rate-cards/{id}/deactivate:
 *   patch:
 *     tags: [Client Rate Cards]
 *     summary: Deactivate client rate card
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
