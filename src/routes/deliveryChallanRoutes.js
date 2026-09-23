const express = require('express');
const router = express.Router();
const { authenticate, authenticateWithQueryToken, authorize } = require('../middleware/auth');
const {
  getChallanByOrder,
  getChallanById,
  getChallanByNumber,
  getAllChallans,
  cancelChallan,
  generateChallanManually,
  getChallanPdf,
  issuePdfToken
} = require('../controllers/deliveryChallanController');

const { USER_ROLES } = require('../config/constants');

const CLIENT_ROLES = [USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN];

// GET /api/v1/challans/number/:challanNumber — must be before /:id
router.get('/number/:challanNumber', authenticate, getChallanByNumber);

// GET /api/v1/challans
router.get('/', authenticate, authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getAllChallans);

// POST /api/v1/challans/:id/pdf-token — issues a 3-min scoped token for the PDF iframe
// Must be before /:id/pdf so Express doesn't match it as /:id with param "pdf-token"
router.post('/:id/pdf-token', authenticate, authorize(CLIENT_ROLES), issuePdfToken);

// GET /api/v1/challans/:id/pdf — streams DC as inline PDF using scoped token
// getChallanPdf validates the scoped token itself — no auth middleware needed here
router.get('/:id/pdf', getChallanPdf);

// GET /api/v1/challans/:id
router.get('/:id', authenticate, authorize(CLIENT_ROLES), getChallanById);

// PATCH /api/v1/challans/:id/cancel
router.patch('/:id/cancel', authenticate, authorize([USER_ROLES.SUPER_ADMIN]), cancelChallan);

module.exports = router;
