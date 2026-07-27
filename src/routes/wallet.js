const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const ctrl = require('../controllers/walletController');

router.use(authenticate);

// ─── Middleware: set wallet context based on user role ─────────────────────────

const setClientWalletContext = (req, res, next) => {
  const customerId = req.user.customerId?._id || req.user.customerId;
  if (!customerId) return res.status(400).json({ success: false, error: 'Customer context required' });
  // branchId: null = HQ wallet, ObjectId = branch wallet
  const branchId = req.user.branchId?._id || req.user.branchId || null;
  req.walletContext = {
    ownerType: 'client',
    ownerId: customerId,
    ownerRef: 'Customer',
    ownerName: req.user.companyName || req.user.firstName || 'Client',
    branchId
  };
  next();
};

const setVendorWalletContext = (req, res, next) => {
  const vendorId = req.user.vendorId;
  if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor context required' });
  req.walletContext = { ownerType: 'vendor', ownerId: vendorId, ownerRef: 'Vendor', ownerName: req.user.companyName || req.user.firstName || 'Vendor' };
  next();
};

// ─── Admin Routes (Dashboard) ─────────────────────────────────────────────────

router.get('/admin/all', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getAllWallets);
router.get('/admin/transactions', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getAllTransactions);
router.get('/admin/platform', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getPlatformWallet);
router.get('/admin/pending', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getPendingApprovals);
router.post('/admin/approve/:id', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.approveTransaction);
router.post('/admin/add-funds', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.adminAddFunds);
router.post('/admin/withdraw', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.adminWithdraw);
router.post('/admin/bank-account', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.adminAddBankAccount);
router.delete('/admin/bank-account/:bankId', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.adminRemoveBankAccount);
router.patch('/admin/bank-account/:bankId/primary', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.adminSetPrimaryBank);

// ─── Client Routes (Web Portal) ──────────────────────────────────────────────

router.get('/my', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), setClientWalletContext, ctrl.getMyWallet);
router.post('/add-funds', authorize([USER_ROLES.CENTRAL_ADMIN]), setClientWalletContext, ctrl.addFunds);
router.post('/withdraw', authorize([USER_ROLES.CENTRAL_ADMIN]), setClientWalletContext, ctrl.withdrawFunds);
router.post('/bank-account', authorize([USER_ROLES.CENTRAL_ADMIN]), setClientWalletContext, ctrl.addBankAccount);
router.delete('/bank-account/:bankId', authorize([USER_ROLES.CENTRAL_ADMIN]), setClientWalletContext, ctrl.removeBankAccount);
router.patch('/bank-account/:bankId/primary', authorize([USER_ROLES.CENTRAL_ADMIN]), setClientWalletContext, ctrl.setPrimaryBank);

// ─── Vendor Routes (Vendor Portal) ───────────────────────────────────────────

router.get('/vendor/my', authorize([USER_ROLES.VENDOR]), setVendorWalletContext, ctrl.getMyWallet);
router.post('/vendor/add-funds', authorize([USER_ROLES.VENDOR]), setVendorWalletContext, ctrl.addFunds);
router.post('/vendor/withdraw', authorize([USER_ROLES.VENDOR]), setVendorWalletContext, ctrl.withdrawFunds);
router.post('/vendor/bank-account', authorize([USER_ROLES.VENDOR]), setVendorWalletContext, ctrl.addBankAccount);
router.delete('/vendor/bank-account/:bankId', authorize([USER_ROLES.VENDOR]), setVendorWalletContext, ctrl.removeBankAccount);
router.patch('/vendor/bank-account/:bankId/primary', authorize([USER_ROLES.VENDOR]), setVendorWalletContext, ctrl.setPrimaryBank);

module.exports = router;
