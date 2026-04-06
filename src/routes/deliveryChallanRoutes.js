const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  getChallanByOrder,
  getChallanById,
  getChallanByNumber,
  getAllChallans,
  cancelChallan,
  generateChallanManually
} = require('../controllers/deliveryChallanController');

const { USER_ROLES } = require('../config/constants');

// GET /api/v1/challans/number/:challanNumber — must be before /:id
router.get('/number/:challanNumber', authenticate, getChallanByNumber);

// GET /api/v1/challans
router.get('/', authenticate, authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getAllChallans);

// GET /api/v1/challans/:id
router.get('/:id', authenticate, getChallanById);

// PATCH /api/v1/challans/:id/cancel
router.patch('/:id/cancel', authenticate, authorize([USER_ROLES.SUPER_ADMIN]), cancelChallan);

module.exports = router;
