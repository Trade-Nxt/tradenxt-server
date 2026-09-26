/**
 * No-store headers for authenticated admin routes.
 *
 * Applied to authenticated admin routes to prevent CDN/proxy caching of
 * price-bearing HTML responses. The admin panel renders exact prices —
 * line unit prices, GST and totals — which the price-confidentiality
 * carve-out in CLAUDE.md permits only on condition that no intermediary
 * can hold them. Without these headers a shared proxy or CDN may cache a
 * 200 text/html by URL and serve it on.
 *
 * Mount it alongside `requireAdmin` so every authenticated admin response
 * carries the headers, not just the ones that remembered to set them.
 * A handler that sets its own `Cache-Control` (the PDF route does) simply
 * overwrites this with an equivalent value.
 *
 * NOT wired up yet — see docs/REBASE-PLAYBOOK.md §7; it goes in with the
 * Package B rebase.
 */

import type { Request, Response, NextFunction } from 'express'

export function noCacheAdmin(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  // Pragma and Expires are for HTTP/1.0 intermediaries that ignore
  // Cache-Control. Redundant against anything modern, harmless to send.
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Expires', '0')
  next()
}
