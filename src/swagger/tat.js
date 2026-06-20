/**
 * @swagger
 * /api/v1/tat/admin:
 *   get:
 *     tags: [TAT]
 *     summary: Get all TAT entries (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: TAT entries list
 *   post:
 *     tags: [TAT]
 *     summary: Create TAT entry (admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               city:
 *                 type: string
 *                 example: Mumbai
 *               state:
 *                 type: string
 *                 example: Maharashtra
 *               vendorId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *               tatDays:
 *                 type: number
 *                 example: 3
 *               isActive:
 *                 type: boolean
 *                 example: true
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: TAT entry created
 *
 * /api/v1/tat/admin/{id}:
 *   put:
 *     tags: [TAT]
 *     summary: Update TAT entry (admin)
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
 *               tatDays:
 *                 type: number
 *               isActive:
 *                 type: boolean
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: TAT entry updated
 *   delete:
 *     tags: [TAT]
 *     summary: Deactivate TAT entry (admin)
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
 *         description: TAT entry deactivated
 *
 * /api/v1/tat/admin/requests:
 *   get:
 *     tags: [TAT]
 *     summary: Get TAT requests (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: TAT requests list
 *
 * /api/v1/tat/admin/requests/{requestId}/review:
 *   put:
 *     tags: [TAT]
 *     summary: Review TAT request (admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [approve, reject]
 *               approvedTatDays:
 *                 type: number
 *               notes:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: TAT request reviewed
 *
 * /api/v1/tat/vendor/my-tat:
 *   get:
 *     tags: [TAT]
 *     summary: Get my TAT entries (vendor)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor's TAT entries
 *
 * /api/v1/tat/vendor/requests:
 *   get:
 *     tags: [TAT]
 *     summary: Get my TAT requests (vendor)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor's TAT requests
 *   post:
 *     tags: [TAT]
 *     summary: Submit TAT request (vendor)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               city:
 *                 type: string
 *                 example: Delhi
 *               state:
 *                 type: string
 *                 example: Delhi
 *               requestedTatDays:
 *                 type: number
 *                 example: 5
 *               reason:
 *                 type: string
 *                 example: High traffic area, need more delivery time
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: TAT request submitted
 */
