/**
 * @swagger
 * /api/v1/vendor-requests:
 *   get:
 *     tags: [Vendor Requests]
 *     summary: Get all vendor requests (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor requests list
 *   post:
 *     tags: [Vendor Requests]
 *     summary: Create vendor request (public, no auth)
 *     security: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               companyName:
 *                 type: string
 *               contactPerson:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               gstin:
 *                 type: string
 *               pan:
 *                 type: string
 *               address:
 *                 type: string
 *               city:
 *                 type: string
 *               state:
 *                 type: string
 *               pincode:
 *                 type: string
 *               categories:
 *                 type: string
 *                 description: JSON array of category IDs
 *               clientId:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Request created
 *
 * /api/v1/vendor-requests/{id}:
 *   get:
 *     tags: [Vendor Requests]
 *     summary: Get vendor request by ID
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
 *         description: Request details
 *
 * /api/v1/vendor-requests/{id}/status:
 *   patch:
 *     tags: [Vendor Requests]
 *     summary: Update vendor request status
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
 *                 enum: [pending, approved, rejected]
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Status updated
 *
 * /api/v1/vendor-requests/{id}/notes:
 *   patch:
 *     tags: [Vendor Requests]
 *     summary: Update vendor request notes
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
 *               notes:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Notes updated
 */
