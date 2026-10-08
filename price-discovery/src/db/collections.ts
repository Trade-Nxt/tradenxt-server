/**
 * Collections owned by price-discovery ONLY.
 *
 * Product, Category, PriceList, Customer, Order all live in
 * tradenxt-server and are accessed via `services/tradenxtClient.ts`,
 * NOT read directly from Mongo here. Keeps ownership clean and lets
 * tradenxt-server evolve its schema without breaking us.
 *
 * The three collections below are ours:
 *   - rfqOtp    short-lived; TTL index on expiresAt
 *   - rfqQuote  frozen priced quote; source of truth for the PDF
 *   - lead      consent + contact for anonymous buyers
 *   - mailQueue outbound mail awaiting retry; gap #3
 *   - idempotencyKeys request keys + cached responses; TTL on expiresAt; gap #2
 *   - consentIpAudit raw consent IP; TTL 90d on consentedAt; gap #6
 *
 * (An earlier revision listed a fourth collection `priceRangeCache` for
 *  public price bands. Leadership dropped the price-explorer feature —
 *  prices only leave the server via the emailed PDF post-OTP — so the
 *  cache is no longer needed.)
 */

export const Collections = {
  rfqOtp: 'rfqOtp',
  rfqQuote: 'rfqQuote',
  lead: 'lead',
  mailQueue: 'mailQueue',
  idempotencyKeys: 'idempotencyKeys',
  consentIpAudit: 'consentIpAudit',
} as const
