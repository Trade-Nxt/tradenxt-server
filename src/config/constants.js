const USER_ROLES = {
  SUPER_ADMIN: 'super_admin',     // Dashboard access only
  OPS_ADMIN: 'super_admin',       // Alias — same role as super_admin
  CENTRAL_ADMIN: 'central_admin', // Full access for customer company, approve orders, all access
  BRANCH_ADMIN: 'branch_admin',   // View and buy products, see invoices and status
  VENDOR: 'vendor'                // Vendor portal access
};

const ORDER_STATUS = {
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  PROCESSING: 'processing',
  PARTIALLY_SHIPPED: 'partially_shipped',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
  PENDING_QUOTE_APPROVAL: 'pending_quote_approval',
  QUOTE_REJECTED: 'quote_rejected'
};

const VENDOR_STATUS = {
  ASSIGNED: 'assigned',
  CONFIRMED: 'confirmed',
  PROCESSING: 'processing',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered'
};

const APPROVAL_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
};

module.exports = {
  USER_ROLES,
  ORDER_STATUS,
  APPROVAL_STATUS,
  VENDOR_STATUS
};