/**
 * @swagger
 * /api/v1/vendor-rate-contracts:
 *   get:
 *     tags: [Vendor Rate Contracts]
 *     summary: List all uploaded rate contracts
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of contracts
 *
 * /api/v1/vendor-rate-contracts/upload:
 *   post:
 *     tags: [Vendor Rate Contracts]
 *     summary: Upload a rate contract agreement file
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Contract uploaded
 *
 * /api/v1/vendor-rate-contracts/{id}:
 *   delete:
 *     tags: [Vendor Rate Contracts]
 *     summary: Delete a rate contract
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
 *         description: Deleted
 */
