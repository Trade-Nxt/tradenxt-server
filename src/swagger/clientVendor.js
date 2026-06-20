/**
 * @swagger
 * /api/v1/client-vendor/onboard:
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Onboard a vendor (central admin BYV)
 *     security:
 *       - bearerAuth: []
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
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Vendor onboarded
 *
 * /api/v1/client-vendor/list:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: List my vendors
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Client's vendors
 *
 * /api/v1/client-vendor/approval-queue:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get approval queue
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Approval queue
 *
 * /api/v1/client-vendor/onboarding-requests:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get onboarding requests
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Onboarding requests
 *
 * /api/v1/client-vendor/onboarding-requests/{id}:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get onboarding request by ID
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
 * /api/v1/client-vendor/onboarding-requests/{id}/approve:
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Approve onboarding request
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
 *         description: Request approved
 *
 * /api/v1/client-vendor/onboarding-requests/{id}/reject:
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Reject onboarding request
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
 *         description: Request rejected
 *
 * /api/v1/client-vendor/vendor/{id}:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get vendor details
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
 *         description: Vendor details
 *
 * /api/v1/client-vendor/approve/{id}:
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Approve vendor request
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
 *         description: Vendor approved
 *
 * /api/v1/client-vendor/reject/{id}:
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Reject vendor request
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
 *         description: Vendor rejected
 *
 * /api/v1/client-vendor/{id}/credentials:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get vendor credentials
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
 *         description: Vendor credentials
 *
 * /api/v1/client-vendor/{id}/set-password:
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Set vendor password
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
 *               password:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Password set
 *
 * /api/v1/client-vendor/{id}:
 *   put:
 *     tags: [Client Vendor (BYV)]
 *     summary: Update vendor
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
 *               companyName:
 *                 type: string
 *               contactDetails:
 *                 type: string
 *                 description: JSON object
 *               addresses:
 *                 type: string
 *                 description: JSON object
 *               settings:
 *                 type: string
 *                 description: JSON object
 *               gstNumber:
 *                 type: string
 *               panNumber:
 *                 type: string
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Vendor updated
 *   delete:
 *     tags: [Client Vendor (BYV)]
 *     summary: Delete vendor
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
 *         description: Vendor deleted
 *
 * /api/v1/client-vendor/{id}/mapping:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get vendor mapping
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
 *         description: Vendor mapping
 *   put:
 *     tags: [Client Vendor (BYV)]
 *     summary: Update vendor mapping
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
 *               categories:
 *                 type: string
 *                 description: JSON array
 *               serviceableLocations:
 *                 type: string
 *                 description: JSON array
 *               leadTimeDays:
 *                 type: number
 *               minimumOrderValue:
 *                 type: number
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Mapping updated
 *
 * /api/v1/client-vendor/invoice-settings:
 *   get:
 *     tags: [Client Vendor (BYV)]
 *     summary: Get invoice settings
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Invoice settings
 *   post:
 *     tags: [Client Vendor (BYV)]
 *     summary: Create/update invoice setting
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
 * /api/v1/client-vendor/invoice-settings/{id}:
 *   delete:
 *     tags: [Client Vendor (BYV)]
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
