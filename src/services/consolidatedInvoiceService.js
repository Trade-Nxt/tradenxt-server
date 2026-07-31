/**
 * consolidatedInvoiceService.js — DISABLED
 *
 * Consolidated invoices are now created and maintained exclusively by
 * autoInvoiceService.js at the moment each order is marked delivered.
 * This cron-based batch path is no longer needed and has been disabled
 * to prevent duplicate consolidated invoices.
 *
 * The /trigger-consolidated route still exists but is a no-op.
 */

async function runConsolidatedInvoicing() {
  console.log('[ConsolidatedInvoiceService] Disabled — consolidated invoices are managed by autoInvoiceService on delivery.');
  return { generated: 0, skipped: 0, errors: [] };
}

module.exports = { runConsolidatedInvoicing };
