const EscrowWallet = require('../models/EscrowWallet');
const WalletTransaction = require('../models/WalletTransaction');

// ─── Get or Create Wallet ─────────────────────────────────────────────────────

async function getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId = null) {
  // For platform wallet, ownerId is null — query only by ownerType to avoid sparse index issues
  const query = ownerType === 'platform'
    ? { ownerType: 'platform' }
    : { ownerType, ownerId, branchId: branchId || null };
  let wallet = await EscrowWallet.findOne(query);
  if (!wallet) {
    wallet = await EscrowWallet.create({ ownerType, ownerId, ownerRef, ownerName, branchId: branchId || null, balance: 0, holdAmount: 0 });
  }
  return wallet;
}

// ─── Populate transactions: Orders for order_payment, Invoices for invoice_payment ──

async function populateTransactions(transactions) {
  const Order = require('../models/Order');
  const Invoice = require('../models/Invoice');

  const invoiceTxns = transactions.filter(t => t.referenceType === 'invoice_payment' && t.referenceId);
  const orderTxns = transactions.filter(t => t.referenceType !== 'invoice_payment' && t.referenceId);

  const orderIds = [...new Set(orderTxns.map(t => t.referenceId.toString()))];
  const invoiceIds = [...new Set(invoiceTxns.map(t => t.referenceId.toString()))];

  const [orders, invoices] = await Promise.all([
    orderIds.length ? Order.find({ _id: { $in: orderIds } }).select('orderNumber placedBy')
      .populate({
        path: 'placedBy',
        select: 'firstName lastName userType customerId branchId',
        populate: [
          { path: 'customerId', select: 'companyName' },
          { path: 'branchId', select: 'companyName branchName' }
        ]
      }) : [],
    invoiceIds.length ? Invoice.find({ _id: { $in: invoiceIds } }).select('invoiceNumber') : []
  ]);

  const orderMap = Object.fromEntries(orders.map(o => [o._id.toString(), o]));
  const invoiceMap = Object.fromEntries(invoices.map(i => [i._id.toString(), i]));

  return transactions.map(t => {
    const obj = t.toObject ? t.toObject() : { ...t };
    if (t.referenceId) {
      obj.referenceId = t.referenceType === 'invoice_payment'
        ? (invoiceMap[t.referenceId.toString()] || null)
        : (orderMap[t.referenceId.toString()] || null);
    }
    return obj;
  });
}


exports.getAllTransactions = async (req, res) => {
  try {
    const { type, ownerType, limit = 100 } = req.query;
    const filter = {};
    if (type) filter.type = type;

    let walletIds = null;
    if (ownerType) {
      const wallets = await EscrowWallet.find({ ownerType }).select('_id');
      walletIds = wallets.map(w => w._id);
      filter.walletId = { $in: walletIds };
    }

    const transactions = await WalletTransaction.find(filter)
      .populate('walletId', 'ownerType ownerName ownerId')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    const populated = await populateTransactions(transactions);

    // Flatten wallet info into each transaction for easy frontend consumption
    const data = populated.map((t, i) => ({
      ...t,
      walletOwnerType: transactions[i].walletId?.ownerType || 'unknown',
      walletOwnerName: transactions[i].walletId?.ownerName || '—',
      walletId: transactions[i].walletId?._id || transactions[i].walletId
    }));

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Get all wallets ───────────────────────────────────────────────────

exports.getAllWallets = async (req, res) => {
  try {
    const { ownerType } = req.query;
    const filter = {};
    if (ownerType) filter.ownerType = ownerType;
    const wallets = await EscrowWallet.find(filter)
      .populate('branchId', 'branchName branchCode')
      .sort({ balance: -1 });
    res.json({ success: true, data: wallets });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Get platform wallet ───────────────────────────────────────────────

exports.getPlatformWallet = async (req, res) => {
  try {
    const wallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    const transactions = await WalletTransaction.find({ walletId: wallet._id })
      .sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: { wallet, transactions } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Get pending approvals ─────────────────────────────────────────────

exports.getPendingApprovals = async (req, res) => {
  try {
    const transactions = await WalletTransaction.find({ approvalStatus: 'pending' })
      .populate('walletId', 'ownerType ownerName ownerId')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: transactions });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Approve/Reject transaction ────────────────────────────────────────

exports.approveTransaction = async (req, res) => {
  try {
    const { action, rejectionReason } = req.body;
    const txn = await WalletTransaction.findById(req.params.id)
      .populate('walletId', 'ownerType ownerId branchId ownerName');
    if (!txn) return res.status(404).json({ success: false, error: 'Transaction not found' });
    if (txn.approvalStatus !== 'pending') return res.status(400).json({ success: false, error: 'Transaction not pending approval' });

    const { logAudit } = require('../services/auditService');
    const walletOwnerId = txn.walletId?.ownerId || null;
    const walletBranchId = txn.walletId?.branchId || null;

    // Resolve root customerId (ownerId is already root for client wallets per setClientWalletContext)
    let auditCustomerId = walletOwnerId;
    let auditBranchId = walletBranchId || null;
    if (walletBranchId) {
      try {
        const Customer = require('../models/Customer');
        const branch = await Customer.findById(walletBranchId).select('parentCustomerId');
        if (branch?.parentCustomerId) auditCustomerId = branch.parentCustomerId;
      } catch { /* non-fatal */ }
    }

    if (action === 'approve') {
      txn.approvalStatus = 'approved';
      txn.approvedBy = req.user?.id;
      txn.approvedAt = new Date();
      await txn.save();

      // Credit the wallet
      const wallet = await EscrowWallet.findById(txn.walletId);
      if (txn.type === 'credit') {
        wallet.balance += txn.amount;
        txn.balanceAfter = wallet.balance;
        await txn.save();
      }
      await wallet.save();

      res.json({ success: true, data: txn });

      // Audit: fund addition approved + wallet credited
      if (auditCustomerId) {
        logAudit({
          customerId: auditCustomerId,
          branchId: auditBranchId,
          actor: req.user,
          category: 'transaction',
          action: 'wallet.funds_approved',
          description: `Fund addition of ₹${txn.amount.toLocaleString('en-IN')} approved — wallet balance updated to ₹${txn.balanceAfter?.toLocaleString('en-IN')}`,
          entityType: 'wallet',
          entityId: txn.walletId?._id || txn.walletId,
          entityRef: txn._id.toString(),
          metadata: { amount: txn.amount, balanceAfter: txn.balanceAfter, approvedBy: req.user?.email }
        });
      }
    } else if (action === 'reject') {
      txn.approvalStatus = 'rejected';
      txn.rejectionReason = rejectionReason || 'Rejected by admin';
      txn.approvedBy = req.user?.id;
      txn.approvedAt = new Date();
      await txn.save();
      res.json({ success: true, data: txn });

      // Audit: fund addition rejected
      if (auditCustomerId) {
        logAudit({
          customerId: auditCustomerId,
          branchId: auditBranchId,
          actor: req.user,
          category: 'transaction',
          action: 'wallet.funds_rejected',
          description: `Fund addition of ₹${txn.amount.toLocaleString('en-IN')} rejected — reason: ${txn.rejectionReason}`,
          entityType: 'wallet',
          entityId: txn.walletId?._id || txn.walletId,
          entityRef: txn._id.toString(),
          metadata: { amount: txn.amount, rejectionReason: txn.rejectionReason, rejectedBy: req.user?.email },
          status: 'failed'
        });
      }
    } else {
      res.status(400).json({ success: false, error: 'action must be "approve" or "reject"' });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── My Wallet (Client or Vendor) ─────────────────────────────────────────────

exports.getMyWallet = async (req, res) => {
  try {
    const { ownerType, ownerId, ownerRef, ownerName, branchId } = req.walletContext;
    const wallet = await getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId);

    // Auto-import bank details from vendor profile if wallet has no bank accounts
    if (ownerType === 'vendor' && wallet.bankAccounts.length === 0 && ownerId) {
      try {
        const Vendor = require('../models/Vendor');
        const vendor = await Vendor.findById(ownerId).select('bankDetails');
        const bank = vendor?.bankDetails;
        if (bank?.accountNumber && bank?.ifscCode && bank?.bankName) {
          wallet.bankAccounts.push({
            accountName: bank.accountName || bank.bankName,
            accountNumber: bank.accountNumber,
            ifscCode: bank.ifscCode,
            bankName: bank.bankName,
            branch: bank.branch || '',
            accountType: bank.accountType || 'current',
            isPrimary: true
          });
          await wallet.save();
        }
      } catch (e) { /* non-fatal */ }
    }

    const limit = parseInt(req.query.limit) || 50;
    const txnFilter = { walletId: wallet._id, approvalStatus: { $ne: 'rejected' } };

    const transactions = await WalletTransaction.find(txnFilter)
      .sort({ createdAt: -1 }).limit(limit);
    const populated = await populateTransactions(transactions);
    res.json({ success: true, data: { wallet, transactions: populated } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Add Funds (Client/Vendor request — needs admin approval) ─────────────────

exports.addFunds = async (req, res) => {
  try {
    const { amount, paymentReference, paymentMode, description } = req.body;
    if (!amount || amount <= 0) return res.status(400).json({ success: false, error: 'Amount must be positive' });

    const { ownerType, ownerId, ownerRef, ownerName, branchId } = req.walletContext;
    const wallet = await getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId);

    const txn = await WalletTransaction.create({
      walletId: wallet._id,
      type: 'credit',
      amount,
      balanceAfter: wallet.balance, // Will update on approval
      description: description || `Fund addition by ${ownerName}`,
      referenceType: 'add_funds',
      approvalStatus: 'pending',
      paymentReference: paymentReference || null,
      paymentMode: paymentMode || 'bank_transfer',
      initiatedBy: req.user?._id || req.user?.id
    });

    res.json({ success: true, message: 'Fund addition request submitted. Pending admin approval.', data: txn });

    // Audit: fund addition requested
    const { logAudit } = require('../services/auditService');
    const addFundsCustomerId = req.walletContext.ownerId;
    if (addFundsCustomerId) {
      // Resolve root customerId for branch users
      let rootCustomerId = addFundsCustomerId;
      const addFundsBranchId = req.walletContext.branchId || null;
      if (addFundsBranchId) {
        try {
          const Customer = require('../models/Customer');
          const branch = await Customer.findById(addFundsBranchId).select('parentCustomerId');
          if (branch?.parentCustomerId) rootCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      logAudit({
        customerId: rootCustomerId,
        branchId: addFundsBranchId,
        actor: req.user,
        category: 'transaction',
        action: 'wallet.funds_requested',
        description: `Fund addition of ₹${amount.toLocaleString('en-IN')} requested by ${req.user.firstName || ''} ${req.user.lastName || ''} — pending admin approval`,
        entityType: 'wallet',
        entityId: wallet._id,
        entityRef: txn._id.toString(),
        metadata: { amount, paymentMode: paymentMode || 'bank_transfer', paymentReference: paymentReference || null }
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Withdraw Funds ───────────────────────────────────────────────────────────

exports.withdrawFunds = async (req, res) => {
  try {
    const { amount, bankAccountId, description } = req.body;
    if (!amount || amount <= 0) return res.status(400).json({ success: false, error: 'Amount must be positive' });

    const { ownerType, ownerId, ownerRef, ownerName, branchId } = req.walletContext;
    const wallet = await getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId);

    const available = wallet.balance - wallet.holdAmount;
    if (amount > available) return res.status(400).json({ success: false, error: `Insufficient balance. Available: ₹${available.toFixed(2)}` });

    // Validate bank account
    if (bankAccountId) {
      const bankAcc = wallet.bankAccounts.id(bankAccountId);
      if (!bankAcc) return res.status(400).json({ success: false, error: 'Bank account not found' });
    }

    // Debit immediately (withdrawal is self-approved for available balance)
    wallet.balance -= amount;
    await wallet.save();

    const txn = await WalletTransaction.create({
      walletId: wallet._id,
      type: 'withdrawal',
      amount,
      balanceAfter: wallet.balance,
      description: description || `Withdrawal to bank account`,
      referenceType: 'withdrawal',
      approvalStatus: 'auto_approved',
      withdrawalBankAccountId: bankAccountId || null,
      initiatedBy: req.user?._id || req.user?.id
    });

    res.json({ success: true, message: 'Withdrawal processed', data: txn });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Bank Account Management ──────────────────────────────────────────────────

exports.addBankAccount = async (req, res) => {
  try {
    const { accountName, accountNumber, ifscCode, bankName, branch, accountType } = req.body;
    if (!accountName || !accountNumber || !ifscCode || !bankName || !branch) {
      return res.status(400).json({ success: false, error: 'accountName, accountNumber, ifscCode, bankName, branch are required' });
    }
    if (!/^[0-9]{9,18}$/.test(accountNumber)) {
      return res.status(400).json({ success: false, error: 'Account number must be 9-18 digits' });
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.toUpperCase())) {
      return res.status(400).json({ success: false, error: 'Invalid IFSC format (e.g. SBIN0001234)' });
    }

    const { ownerType, ownerId, ownerRef, ownerName, branchId } = req.walletContext;
    const wallet = await getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId);

    const isPrimary = wallet.bankAccounts.length === 0;
    wallet.bankAccounts.push({ accountName, accountNumber, ifscCode, bankName, branch, accountType: accountType || 'current', isPrimary });
    await wallet.save();

    res.json({ success: true, data: wallet.bankAccounts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.removeBankAccount = async (req, res) => {
  try {
    const { ownerType, ownerId, ownerRef, ownerName, branchId } = req.walletContext;
    const wallet = await getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId);

    wallet.bankAccounts.pull({ _id: req.params.bankId });
    await wallet.save();

    res.json({ success: true, data: wallet.bankAccounts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.setPrimaryBank = async (req, res) => {
  try {
    const { ownerType, ownerId, ownerRef, ownerName, branchId } = req.walletContext;
    const wallet = await getOrCreateWallet(ownerType, ownerId, ownerRef, ownerName, branchId);

    wallet.bankAccounts.forEach(acc => { acc.isPrimary = acc._id.toString() === req.params.bankId; });
    await wallet.save();

    res.json({ success: true, data: wallet.bankAccounts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Add funds directly (no approval needed) ───────────────────────────

exports.adminAddFunds = async (req, res) => {
  try {
    const { walletId, amount, description, paymentReference } = req.body;
    if (!walletId || !amount || amount <= 0) return res.status(400).json({ success: false, error: 'walletId and positive amount required' });

    const wallet = await EscrowWallet.findById(walletId);
    if (!wallet) return res.status(404).json({ success: false, error: 'Wallet not found' });

    wallet.balance += amount;
    await wallet.save();

    const txn = await WalletTransaction.create({
      walletId: wallet._id,
      type: 'credit',
      amount,
      balanceAfter: wallet.balance,
      description: description || 'Admin credit',
      referenceType: 'manual',
      approvalStatus: 'auto_approved',
      paymentReference,
      initiatedBy: req.user?.id
    });

    res.json({ success: true, data: { wallet, transaction: txn } });

    // Audit: admin directly credited wallet
    if (wallet.ownerType === 'client' && wallet.ownerId) {
      const { logAudit } = require('../services/auditService');
      let auditCustomerId = wallet.ownerId;
      const auditBranchId = wallet.branchId || null;
      if (auditBranchId) {
        try {
          const Customer = require('../models/Customer');
          const branch = await Customer.findById(auditBranchId).select('parentCustomerId');
          if (branch?.parentCustomerId) auditCustomerId = branch.parentCustomerId;
        } catch { /* non-fatal */ }
      }
      logAudit({
        customerId: auditCustomerId,
        branchId: auditBranchId,
        actor: req.user,
        category: 'transaction',
        action: 'wallet.funds_approved',
        description: `₹${amount.toLocaleString('en-IN')} added directly to wallet by admin — new balance ₹${wallet.balance.toLocaleString('en-IN')}`,
        entityType: 'wallet',
        entityId: wallet._id,
        metadata: { amount, balanceAfter: wallet.balance, paymentReference: paymentReference || null }
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Withdraw from any wallet (no approval needed) ─────────────────────

exports.adminWithdraw = async (req, res) => {
  try {
    const { walletId, amount, description, paymentReference } = req.body;
    if (!walletId || !amount || amount <= 0) return res.status(400).json({ success: false, error: 'walletId and positive amount required' });

    const wallet = await EscrowWallet.findById(walletId);
    if (!wallet) return res.status(404).json({ success: false, error: 'Wallet not found' });

    if (wallet.balance < amount) return res.status(400).json({ success: false, error: `Insufficient balance. Available: ₹${wallet.balance.toFixed(2)}` });

    wallet.balance -= amount;
    await wallet.save();

    const txn = await WalletTransaction.create({
      walletId: wallet._id,
      type: 'debit',
      amount,
      balanceAfter: wallet.balance,
      description: description || 'Admin withdrawal',
      referenceType: 'manual',
      approvalStatus: 'auto_approved',
      paymentReference,
      initiatedBy: req.user?.id
    });

    res.json({ success: true, data: { wallet, transaction: txn } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Admin: Platform Bank Account Management ──────────────────────────────────

exports.adminAddBankAccount = async (req, res) => {
  try {
    const { accountName, accountNumber, ifscCode, bankName, branch, accountType } = req.body;
    if (!accountName || !accountNumber || !ifscCode || !bankName || !branch) {
      return res.status(400).json({ success: false, error: 'accountName, accountNumber, ifscCode, bankName, branch are required' });
    }
    if (!/^[0-9]{9,18}$/.test(accountNumber)) {
      return res.status(400).json({ success: false, error: 'Account number must be 9-18 digits' });
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.toUpperCase())) {
      return res.status(400).json({ success: false, error: 'Invalid IFSC format (e.g. SBIN0001234)' });
    }
    const wallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    const isPrimary = wallet.bankAccounts.length === 0;
    wallet.bankAccounts.push({ accountName, accountNumber, ifscCode, bankName, branch, accountType: accountType || 'current', isPrimary });
    await wallet.save();
    res.json({ success: true, data: wallet.bankAccounts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.adminRemoveBankAccount = async (req, res) => {
  try {
    const wallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    wallet.bankAccounts.pull({ _id: req.params.bankId });
    await wallet.save();
    res.json({ success: true, data: wallet.bankAccounts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.adminSetPrimaryBank = async (req, res) => {
  try {
    const wallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    wallet.bankAccounts.forEach(acc => { acc.isPrimary = acc._id.toString() === req.params.bankId; });
    await wallet.save();
    res.json({ success: true, data: wallet.bankAccounts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

module.exports.getOrCreateWallet = getOrCreateWallet;
