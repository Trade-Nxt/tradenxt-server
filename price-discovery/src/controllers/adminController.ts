/**
 * Admin review panel (Package B).
 *
 * Server-rendered pages under /admin. Approving a held quote calls the
 * EXISTING deliverQuote — no new mail/PDF code. Double-click safety comes
 * from a conditional findOneAndUpdate on { status: 'held' }.
 */

import type { Router, Request, Response } from 'express'
import { mongoStatus } from '../db/mongo.js'
import { RfqQuote, type RfqQuoteDoc } from '../db/models/RfqQuote.js'
import { renderProposalPdf, type PricedQuote } from '../services/pdfRenderer.js'
import { deliverQuote } from '../services/quoteOrchestrator.js'
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  requireAdmin,
  signAdminToken,
  verifyAdminCredentials,
} from '../services/adminAuth.js'
import { noCacheAdmin } from '../middleware/noCacheAdmin.js'
import { adminLoginRateLimit } from '../middleware/adminLoginRateLimit.js'
import { issueAdminCsrfToken, requireAdminCsrf } from '../middleware/adminCsrf.js'
import {
  renderError,
  renderLogin,
  renderQueue,
  renderQuoteDetail,
} from '../views/adminHtml.js'

/** Map a persisted quote doc to the PricedQuote shape the PDF/mailer expects. */
function toPricedQuote(doc: RfqQuoteDoc): PricedQuote {
  return {
    quoteRef: doc.quoteRef,
    createdAt: new Date(doc.createdAt).toISOString(),
    validUntil: new Date(doc.validUntil).toISOString(),
    buyer: {
      companyName: doc.buyer.companyName,
      email: doc.buyer.email,
      mobile: doc.buyer.mobile,
      industry: doc.buyer.industry,
      deliveryState: doc.buyer.deliveryState,
      deliveryPincode: doc.buyer.deliveryPincode,
    },
    zoneId: doc.zoneId,
    lines: doc.lines,
    subtotal: doc.subtotal,
    totalGst: doc.totalGst,
    grandTotal: doc.grandTotal,
    currency: doc.currency,
  }
}

/** Guard for routes that need Mongo — the admin panel is meaningless in stub. */
function requireDb(res: Response): boolean {
  if (!mongoStatus.connected) {
    res
      .status(503)
      .send(
        renderError(
          'Admin panel requires a database connection. Set MONGO_URI and restart.'
        )
      )
    return false
  }
  return true
}

export function adminRoutes(r: Router) {
  // ── Login (public) ──
  r.get('/admin/login', (_req, res) => {
    res.status(200).send(renderLogin())
  })

  // Guessing guard — 5/IP/15min, reusing the task-4 store. Mounted
  // before the handler so a rejected attempt never reaches bcrypt.
  r.post('/admin/login', adminLoginRateLimit, async (req, res, next) => {
    try {
      // Accounts are keyed by username (salesops, techops), but the HTML
      // form posts a field called `email` and the env fallback account is
      // an address. Accept either spelling so an API caller sending
      // `username` is not silently 401'd by a field-name mismatch.
      const identifier = String(req.body?.username ?? req.body?.email ?? '')
      const password = String(req.body?.password ?? '')

      if (!identifier || !password) {
        return res
          .status(400)
          .send(renderLogin({ error: 'Username and password are required.' }))
      }

      const admin = await verifyAdminCredentials(identifier, password)
      if (!admin) {
        // Generic error — don't reveal which field was wrong.
        return res
          .status(401)
          .send(renderLogin({ error: 'Invalid username or password.' }))
      }
      const token = signAdminToken(admin)
      res.cookie(ADMIN_COOKIE, token, adminCookieOptions())
      res.redirect('/api/admin/queue')
    } catch (err) {
      next(err)
    }
  })

  r.post('/admin/logout', requireAdminCsrf, (_req, res) => {
    res.clearCookie(ADMIN_COOKIE, adminCookieOptions())
    res.redirect('/api/admin/login')
  })

  // ── Queue ──
  r.get('/admin/queue', requireAdmin, noCacheAdmin, issueAdminCsrfToken, async (req, res, next) => {
    try {
      if (!requireDb(res)) return
      const quotes = await RfqQuote.find({ status: 'held' })
        .sort({ createdAt: -1 })
        .lean<RfqQuoteDoc[]>()
      res.status(200).send(renderQueue(quotes, req.admin?.email ?? '', req.csrfToken ?? ''))
    } catch (err) {
      next(err)
    }
  })

  // ── Quote detail ──
  r.get('/admin/quote/:quoteRef', requireAdmin, noCacheAdmin, issueAdminCsrfToken, async (req, res, next) => {
    try {
      if (!requireDb(res)) return
      const quote = await RfqQuote.findOne({
        quoteRef: req.params.quoteRef,
      }).lean<RfqQuoteDoc | null>()
      if (!quote) return res.status(404).send(renderError('Quote not found.'))
      res.status(200).send(renderQuoteDetail(quote, req.csrfToken ?? ''))
    } catch (err) {
      next(err)
    }
  })

  // ── PDF preview — fresh render from stored data, no caching ──
  r.get('/admin/quote/:quoteRef/pdf', requireAdmin, noCacheAdmin, async (req, res, next) => {
    try {
      if (!requireDb(res)) return
      const quote = await RfqQuote.findOne({
        quoteRef: req.params.quoteRef,
      }).lean<RfqQuoteDoc | null>()
      if (!quote) return res.status(404).send(renderError('Quote not found.'))

      const pdfBytes = await renderProposalPdf(toPricedQuote(quote))
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${quote.quoteRef}.pdf"`
      )
      res.status(200).end(Buffer.from(pdfBytes))
    } catch (err) {
      next(err)
    }
  })

  // ── Approve → deliver (double-click safe) ──
  r.post('/admin/quote/:quoteRef/approve', requireAdmin, noCacheAdmin, requireAdminCsrf, async (req, res, next) => {
    try {
      if (!requireDb(res)) return
      const quoteRef = req.params.quoteRef

      // Optimistic status flip FIRST so a double-click can't double-send.
      // Only one request will match { status: 'held' }.
      const updated = await RfqQuote.findOneAndUpdate(
        { quoteRef, status: 'held' },
        {
          $set: {
            status: 'approved',
            approvedAt: new Date(),
            approvedBy: req.admin?.id,
          },
        },
        { new: true }
      ).lean<RfqQuoteDoc | null>()

      if (!updated) {
        // Not found, or someone already actioned it.
        return res.redirect('/api/admin/queue')
      }

      try {
        // deliverQuote renders the PDF, emails it, and flips status →
        // 'delivered' on success (see quoteOrchestrator).
        await deliverQuote(toPricedQuote(updated))
        return res.redirect('/api/admin/queue')
      } catch {
        // Delivery failed after the status flip — revert to 'held' so it
        // can be retried from the queue.
        await RfqQuote.updateOne(
          { quoteRef },
          {
            $set: { status: 'held' },
            $unset: { approvedAt: '', approvedBy: '' },
          }
        )
        return res
          .status(500)
          .send(
            renderError(
              'Approval succeeded but delivery failed. Quote returned to the queue.'
            )
          )
      }
    } catch (err) {
      next(err)
    }
  })

  // ── Reject (no email) ──
  r.post('/admin/quote/:quoteRef/reject', requireAdmin, noCacheAdmin, requireAdminCsrf, async (req, res, next) => {
    try {
      if (!requireDb(res)) return
      const reason = String(req.body?.reason ?? '').slice(0, 2000)
      await RfqQuote.findOneAndUpdate(
        { quoteRef: req.params.quoteRef, status: 'held' },
        {
          $set: {
            status: 'rejected',
            rejectedAt: new Date(),
            rejectionReason: reason || undefined,
          },
        }
      )
      res.redirect('/api/admin/queue')
    } catch (err) {
      next(err)
    }
  })
}
