/**
 * @swagger
 * /api/v1/products:
 *   get:
 *     tags: [Products]
 *     summary: Get all products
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
 *         name: category
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           example: A4 Paper
 *     responses:
 *       200:
 *         description: Products list
 *   post:
 *     tags: [Products]
 *     summary: Create product with images
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: A4 Copy Paper 75GSM
 *               category:
 *                 type: string
 *                 example: 507f1f77bcf86cd799439011
 *               brand:
 *                 type: string
 *                 example: JK Copier
 *               description:
 *                 type: string
 *                 example: Premium quality A4 size copier paper, 75 GSM, 500 sheets per ream
 *               basePrice:
 *                 type: number
 *                 example: 250
 *               mrp:
 *                 type: number
 *                 example: 320
 *               gstRate:
 *                 type: number
 *                 example: 12
 *               hsnCode:
 *                 type: string
 *                 example: "48025510"
 *               unit:
 *                 type: string
 *                 example: pack
 *               packSize:
 *                 type: string
 *                 example: "500"
 *               packLabel:
 *                 type: string
 *                 example: 500 Sheets
 *               packUom:
 *                 type: string
 *                 example: sheets
 *               minOrderQty:
 *                 type: number
 *                 example: 1
 *               images:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       201:
 *         description: Product created
 *
 * /api/v1/products/search:
 *   get:
 *     tags: [Products]
 *     summary: Search products
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *           example: paper
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *     responses:
 *       200:
 *         description: Search results
 *
 * /api/v1/products/excel-upload:
 *   post:
 *     tags: [Products]
 *     summary: Bulk upload products via Excel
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
 *         description: Upload result
 *
 * /api/v1/products/excel-template:
 *   get:
 *     tags: [Products]
 *     summary: Download product Excel template
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Excel file
 *
 * /api/v1/products/bulk-upload:
 *   post:
 *     tags: [Products]
 *     summary: Bulk upload products JSON
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               products:
 *                 type: string
 *                 example: '[{"name":"Blue Ballpoint Pen","categoryId":"507f1f77bcf86cd799439011","brand":"Cello","pricing":{"basePrice":10,"mrp":15,"gstRate":18,"hsnCode":"96081000"},"inventory":{"unit":"piece","minOrderQty":10}}]'
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               products:
 *                 - name: Blue Ballpoint Pen
 *                   categoryId: 507f1f77bcf86cd799439011
 *                   brand: Cello
 *                   pricing:
 *                     basePrice: 10
 *                     mrp: 15
 *                     gstRate: 18
 *                     hsnCode: "96081000"
 *                   inventory:
 *                     unit: piece
 *                     minOrderQty: 10
 *     responses:
 *       200:
 *         description: Bulk upload result
 *
 * /api/v1/products/{id}:
 *   get:
 *     tags: [Products]
 *     summary: Get product by ID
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
 *         description: Product details
 *   put:
 *     tags: [Products]
 *     summary: Update product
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
 *                 example: A4 Copy Paper 80GSM Premium
 *               brand:
 *                 type: string
 *                 example: JK Copier
 *               basePrice:
 *                 type: number
 *                 example: 280
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               name: A4 Copy Paper 80GSM Premium
 *               brand: JK Copier
 *               pricing:
 *                 basePrice: 280
 *                 mrp: 350
 *     responses:
 *       200:
 *         description: Product updated
 *   delete:
 *     tags: [Products]
 *     summary: Delete product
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
 *         description: Product deleted
 *
 * /api/v1/products/{id}/images:
 *   post:
 *     tags: [Products]
 *     summary: Upload images to product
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
 *               images:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       200:
 *         description: Images uploaded
 *
 * /api/v1/products/{id}/images/{imageIndex}:
 *   delete:
 *     tags: [Products]
 *     summary: Delete product image
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 507f1f77bcf86cd799439011
 *       - in: path
 *         name: imageIndex
 *         required: true
 *         schema:
 *           type: integer
 *           example: 0
 *     responses:
 *       200:
 *         description: Image deleted
 */

/**
 * @swagger
 * /api/v1/categories/public:
 *   get:
 *     tags: [Categories]
 *     summary: Get categories (public, no auth)
 *     security: []
 *     responses:
 *       200:
 *         description: Categories list
 *
 * /api/v1/categories:
 *   get:
 *     tags: [Categories]
 *     summary: Get all categories
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Categories list
 *   post:
 *     tags: [Categories]
 *     summary: Create category
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               level1MainCategory:
 *                 type: string
 *                 example: Office Supplies
 *               level2SubCategory:
 *                 type: string
 *                 example: Paper Products
 *               level3ProductType:
 *                 type: string
 *                 example: Copier Paper
 *               hsnCode:
 *                 type: string
 *                 example: "48025510"
 *               gstRate:
 *                 type: number
 *                 example: 12
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               level1MainCategory: Office Supplies
 *               level2SubCategory: Paper Products
 *               level3ProductType: Copier Paper
 *               hsnCode: "48025510"
 *               gstRate: 12
 *     responses:
 *       201:
 *         description: Category created
 *
 * /api/v1/categories/hierarchy:
 *   get:
 *     tags: [Categories]
 *     summary: Get category hierarchy
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Category hierarchy
 *
 * /api/v1/categories/level1:
 *   get:
 *     tags: [Categories]
 *     summary: Get level 1 categories
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Level 1 categories
 *
 * /api/v1/categories/level2/{level1}:
 *   get:
 *     tags: [Categories]
 *     summary: Get level 2 categories for a level 1
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: level1
 *         required: true
 *         schema:
 *           type: string
 *           example: Office Supplies
 *     responses:
 *       200:
 *         description: Level 2 categories
 *
 * /api/v1/categories/level3/{level1}/{level2}:
 *   get:
 *     tags: [Categories]
 *     summary: Get level 3 categories
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: level1
 *         required: true
 *         schema:
 *           type: string
 *           example: Office Supplies
 *       - in: path
 *         name: level2
 *         required: true
 *         schema:
 *           type: string
 *           example: Paper Products
 *     responses:
 *       200:
 *         description: Level 3 categories
 *
 * /api/v1/categories/hsn/{hsnCode}:
 *   get:
 *     tags: [Categories]
 *     summary: Get category by HSN code
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: hsnCode
 *         required: true
 *         schema:
 *           type: string
 *           example: "48025510"
 *     responses:
 *       200:
 *         description: Category details
 *
 * /api/v1/categories/excel-upload:
 *   post:
 *     tags: [Categories]
 *     summary: Upload categories via Excel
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
 *         description: Upload result
 *
 * /api/v1/categories/excel-template:
 *   get:
 *     tags: [Categories]
 *     summary: Download category Excel template
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Excel file
 *
 * /api/v1/categories/{id}:
 *   get:
 *     tags: [Categories]
 *     summary: Get category by ID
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
 *         description: Category details
 *   put:
 *     tags: [Categories]
 *     summary: Update category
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
 *               level1MainCategory:
 *                 type: string
 *                 example: Office Supplies
 *               level2SubCategory:
 *                 type: string
 *                 example: Writing Instruments
 *               level3ProductType:
 *                 type: string
 *                 example: Ballpoint Pens
 *         application/json:
 *           schema:
 *             type: object
 *             example:
 *               level2SubCategory: Writing Instruments
 *               level3ProductType: Ballpoint Pens
 *     responses:
 *       200:
 *         description: Category updated
 *   delete:
 *     tags: [Categories]
 *     summary: Delete category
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
 *         description: Category deleted
 */
