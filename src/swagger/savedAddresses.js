/**
 * @swagger
 * /api/v1/branches/{branchId}/saved-addresses:
 *   get:
 *     tags: [Saved Addresses]
 *     summary: Get saved addresses for branch
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Saved addresses list
 *   post:
 *     tags: [Saved Addresses]
 *     summary: Create saved address
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               label:
 *                 type: string
 *                 example: Main Office
 *               addressLine1:
 *                 type: string
 *                 example: 42 MG Road, Andheri East
 *               addressLine2:
 *                 type: string
 *                 example: Near Metro Station
 *               city:
 *                 type: string
 *                 example: Mumbai
 *               state:
 *                 type: string
 *                 example: Maharashtra
 *               pincode:
 *                 type: string
 *                 example: "400069"
 *               contactName:
 *                 type: string
 *                 example: Reception Desk
 *               contactPhone:
 *                 type: string
 *                 example: "+91-9876543210"
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Address saved
 *
 * /api/v1/branches/{branchId}/saved-addresses/{addressId}:
 *   patch:
 *     tags: [Saved Addresses]
 *     summary: Update saved address
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: addressId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               label:
 *                 type: string
 *               addressLine1:
 *                 type: string
 *               addressLine2:
 *                 type: string
 *               city:
 *                 type: string
 *               state:
 *                 type: string
 *               pincode:
 *                 type: string
 *               contactName:
 *                 type: string
 *               contactPhone:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Address updated
 *   delete:
 *     tags: [Saved Addresses]
 *     summary: Delete saved address
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: addressId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Address deleted
 */
