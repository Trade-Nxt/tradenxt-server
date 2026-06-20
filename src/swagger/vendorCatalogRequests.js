/**
 * @swagger
 * /api/v1/vendor-catalog-requests/upload:
 *   post:
 *     tags: [Vendor Catalog Requests]
 *     summary: Upload catalog file (vendor)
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
 *       200:
 *         description: File uploaded
 *
 * /api/v1/vendor-catalog-requests/my-uploads:
 *   get:
 *     tags: [Vendor Catalog Requests]
 *     summary: Get my uploads (vendor)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vendor's uploads
 *
 * /api/v1/vendor-catalog-requests:
 *   get:
 *     tags: [Vendor Catalog Requests]
 *     summary: Get all uploads (admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All catalog uploads
 *
 * /api/v1/vendor-catalog-requests/{id}/download:
 *   get:
 *     tags: [Vendor Catalog Requests]
 *     summary: Download catalog file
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
 *         description: File download
 */
