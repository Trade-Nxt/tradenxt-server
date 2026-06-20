/**
 * @swagger
 * /api/v1/customers/public-list:
 *   get:
 *     tags: [Customers]
 *     summary: Public list of customers (no auth)
 *     security: []
 *     responses:
 *       200:
 *         description: List of customers
 *
 * /api/v1/customers:
 *   get:
 *     tags: [Customers]
 *     summary: Get all customers
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 10
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           example: Reliance
 *     responses:
 *       200:
 *         description: Customers list
 *   post:
 *     tags: [Customers]
 *     summary: Create customer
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
 *                 example: Reliance Industries Ltd
 *               contactDetails:
 *                 type: string
 *                 example: '{"primaryContact":"Mukesh Ambani","email":"contact@reliance.com","phone":"+91-9876543210"}'
 *               gstNumber:
 *                 type: string
 *                 example: 27AABCR1234F1ZQ
 *               panNumber:
 *                 type: string
 *                 example: AABCR1234F
 *               addresses:
 *                 type: string
 *                 example: '{"billing":{"street":"Maker Chambers IV","city":"Mumbai","state":"Maharashtra","pincode":"400021"}}'
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               companyName: Reliance Industries Ltd
 *               contactDetails:
 *                 primaryContact: Mukesh Ambani
 *                 email: contact@reliance.com
 *                 phone: "+91-9876543210"
 *               gstNumber: 27AABCR1234F1ZQ
 *               panNumber: AABCR1234F
 *               addresses:
 *                 billing:
 *                   street: Maker Chambers IV
 *                   city: Mumbai
 *                   state: Maharashtra
 *                   pincode: "400021"
 *     responses:
 *       201:
 *         description: Customer created
 *
 * /api/v1/customers/bulk:
 *   post:
 *     tags: [Customers]
 *     summary: Bulk create customers
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               customers:
 *                 type: string
 *                 example: '[{"companyName":"ABC Corp","contactDetails":{"primaryContact":"John","email":"john@abc.com","phone":"+91-9000000001"}}]'
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               customers:
 *                 - companyName: ABC Corp
 *                   contactDetails:
 *                     primaryContact: John
 *                     email: john@abc.com
 *                     phone: "+91-9000000001"
 *     responses:
 *       201:
 *         description: Customers created
 *
 * /api/v1/customers/{id}:
 *   get:
 *     tags: [Customers]
 *     summary: Get customer by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Customer details
 *   put:
 *     tags: [Customers]
 *     summary: Update customer
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               companyName:
 *                 type: string
 *                 example: Reliance Industries Pvt Ltd
 *               contactDetails:
 *                 type: string
 *                 example: '{"primaryContact":"Mukesh Ambani","email":"admin@reliance.com","phone":"+91-9876543210"}'
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               companyName: Reliance Industries Pvt Ltd
 *     responses:
 *       200:
 *         description: Customer updated
 *   delete:
 *     tags: [Customers]
 *     summary: Delete customer
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Customer deleted
 *
 * /api/v1/customers/{id}/locations:
 *   post:
 *     tags: [Customers]
 *     summary: Add location to customer
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               name:
 *                 type: string
 *                 example: Mumbai Warehouse
 *               type:
 *                 type: string
 *                 example: warehouse
 *               address:
 *                 type: string
 *                 example: '{"street":"Plot 45, MIDC Andheri","city":"Mumbai","state":"Maharashtra","pincode":"400093"}'
 *               monthlyBudget:
 *                 type: number
 *                 example: 500000
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               name: Mumbai Warehouse
 *               type: warehouse
 *               address:
 *                 street: Plot 45, MIDC Andheri
 *                 city: Mumbai
 *                 state: Maharashtra
 *                 pincode: "400093"
 *               monthlyBudget: 500000
 *     responses:
 *       201:
 *         description: Location added
 *
 * /api/v1/customers/{id}/users:
 *   get:
 *     tags: [Customers]
 *     summary: Get customer users
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Customer users
 *   post:
 *     tags: [Customers]
 *     summary: Create user for customer
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               firstName:
 *                 type: string
 *                 example: Rahul
 *               lastName:
 *                 type: string
 *                 example: Sharma
 *               email:
 *                 type: string
 *                 example: rahul.sharma@reliance.com
 *               password:
 *                 type: string
 *                 example: Welcome@123
 *               role:
 *                 type: string
 *                 example: central_admin
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               firstName: Rahul
 *               lastName: Sharma
 *               email: rahul.sharma@reliance.com
 *               password: Welcome@123
 *               role: central_admin
 *     responses:
 *       201:
 *         description: User created
 *
 * /api/v1/customers/{id}/documents:
 *   post:
 *     tags: [Customers]
 *     summary: Upload customer document
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               document:
 *                 type: string
 *                 format: binary
 *               type:
 *                 type: string
 *                 example: gst_certificate
 *     responses:
 *       200:
 *         description: Document uploaded
 *
 * /api/v1/customers/{id}/byv:
 *   patch:
 *     tags: [Customers]
 *     summary: Toggle BYV for customer
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               byvEnabled:
 *                 type: boolean
 *                 example: true
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               byvEnabled: true
 *     responses:
 *       200:
 *         description: BYV toggled
 *
 * /api/v1/customers/{id}/branches:
 *   get:
 *     tags: [Customers]
 *     summary: Get customer branches
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Branches list
 *   post:
 *     tags: [Customers]
 *     summary: Create branch for customer
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               branchName:
 *                 type: string
 *                 example: Mumbai Branch
 *               branchCode:
 *                 type: string
 *                 example: MUM001
 *               city:
 *                 type: string
 *                 example: Mumbai
 *               state:
 *                 type: string
 *                 example: Maharashtra
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               branchName: Mumbai Branch
 *               branchCode: MUM001
 *               city: Mumbai
 *               state: Maharashtra
 *     responses:
 *       201:
 *         description: Branch created
 */

/**
 * @swagger
 * /api/v1/users:
 *   get:
 *     tags: [Users]
 *     summary: Get all users
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 10
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           example: central_admin
 *     responses:
 *       200:
 *         description: Users list
 *   post:
 *     tags: [Users]
 *     summary: Create user
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *                 example: Priya
 *               lastName:
 *                 type: string
 *                 example: Patel
 *               email:
 *                 type: string
 *                 example: priya.patel@company.com
 *               password:
 *                 type: string
 *                 example: Welcome@123
 *               role:
 *                 type: string
 *                 enum: [super_admin, central_admin, branch_admin, vendor]
 *                 example: central_admin
 *               customerId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               firstName: Priya
 *               lastName: Patel
 *               email: priya.patel@company.com
 *               password: Welcome@123
 *               role: central_admin
 *               customerId: 507f1f77bcf86cd799439011
 *     responses:
 *       201:
 *         description: User created
 *
 * /api/v1/users/{id}:
 *   get:
 *     tags: [Users]
 *     summary: Get user by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: User details
 *   put:
 *     tags: [Users]
 *     summary: Update user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               firstName:
 *                 type: string
 *                 example: Priya
 *               lastName:
 *                 type: string
 *                 example: Patel
 *               isActive:
 *                 type: boolean
 *                 example: true
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               firstName: Priya
 *               lastName: Patel
 *               isActive: true
 *     responses:
 *       200:
 *         description: User updated
 *   delete:
 *     tags: [Users]
 *     summary: Delete user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: User deleted
 *
 * /api/v1/users/{id}/status:
 *   patch:
 *     tags: [Users]
 *     summary: Update user status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               isActive:
 *                 type: boolean
 *                 example: false
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               isActive: false
 *     responses:
 *       200:
 *         description: Status updated
 */

/**
 * @swagger
 * /api/v1/branches:
 *   get:
 *     tags: [Branches]
 *     summary: Get all branches
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Branches list
 *   post:
 *     tags: [Branches]
 *     summary: Create branch
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               branchName:
 *                 type: string
 *                 example: Delhi NCR Branch
 *               branchCode:
 *                 type: string
 *                 example: DEL001
 *               customerId:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *               city:
 *                 type: string
 *                 example: New Delhi
 *               state:
 *                 type: string
 *                 example: Delhi
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               branchName: Delhi NCR Branch
 *               branchCode: DEL001
 *               customerId: 507f1f77bcf86cd799439011
 *               city: New Delhi
 *               state: Delhi
 *     responses:
 *       201:
 *         description: Branch created
 *
 * /api/v1/branches/{id}:
 *   get:
 *     tags: [Branches]
 *     summary: Get branch by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Branch details
 *   put:
 *     tags: [Branches]
 *     summary: Update branch
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               branchName:
 *                 type: string
 *                 example: Delhi NCR Branch Updated
 *               city:
 *                 type: string
 *                 example: Gurugram
 *               state:
 *                 type: string
 *                 example: Haryana
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               branchName: Delhi NCR Branch Updated
 *               city: Gurugram
 *               state: Haryana
 *     responses:
 *       200:
 *         description: Branch updated
 *   delete:
 *     tags: [Branches]
 *     summary: Delete branch
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Branch deleted
 *
 * /api/v1/branches/{id}/users:
 *   get:
 *     tags: [Branches]
 *     summary: Get branch users
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Branch users
 *   post:
 *     tags: [Branches]
 *     summary: Create branch user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               firstName:
 *                 type: string
 *                 example: Amit
 *               lastName:
 *                 type: string
 *                 example: Kumar
 *               email:
 *                 type: string
 *                 example: amit.kumar@branch.com
 *               password:
 *                 type: string
 *                 example: Branch@123
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               firstName: Amit
 *               lastName: Kumar
 *               email: amit.kumar@branch.com
 *               password: Branch@123
 *     responses:
 *       201:
 *         description: User created
 */
