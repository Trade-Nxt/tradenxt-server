/**
 * CSRF protection for the admin panel's state-changing forms.
 *
 * SHAPE: double-submit cookie. A random token is set in a readable cookie
 * and echoed in a hidden field on every admin form; a POST is accepted
 * only when the two match. Chosen because the admin session is already
 * cookie-based and the panel is already server-rendered plain forms, so
 * the token rides along with what exists — no session store to consult,
 * no new collection, and nothing for the JWT to carry. A server-verified
 * token would have needed somewhere to keep it, and the admin session is
 * a stateless JWT with nowhere to put one.
 *
 * WHY IT WORKS: an attacker's page can make a browser POST here, but the
 * same-origin policy stops it reading our cookie, so it cannot put the
 * matching value in the form body. The forged request arrives with a
 * session cookie and no usable token, and is rejected.
 *
 * The CSRF cookie is deliberately NOT HttpOnly — the page has to read it
 * to echo it. That is safe: the token is not a credential, it authorises
 * nothing on its own, and an attacker who can already run script on our
 * origin has beaten every CSRF defence anyway. The SESSION cookie stays
 * HttpOnly and sameSite=strict; this adds a layer rather than replacing
 * one.
 */

import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'
import { config } from '../config.js'

export const CSRF_COOKIE = 'pd_admin_csrf'
export const CSRF_FIELD = '_csrf'

/** Where the current request's token is stashed for the view layer. */
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      csrfToken?: string
    }
  }
}

function csrfCookieOptions() {
  return {
    // NOT httpOnly — see the module comment.
    httpOnly: false,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict' as const,
    path: '/api/admin',
  }
}

/** Constant-time compare that tolerates differing lengths. */
function tokensMatch(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8')
  const right = Buffer.from(b, 'utf8')
  if (left.length !== right.length || left.length === 0) return false
  return timingSafeEqual(left, right)
}

/**
 * Issue a token for a rendered admin page.
 *
 * Reuses the existing cookie when there is one, so opening a second tab
 * does not invalidate the first tab's forms.
 */
export function issueAdminCsrfToken(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const existing = req.cookies?.[CSRF_COOKIE] as string | undefined
  const token = existing && existing.length > 0 ? existing : randomBytes(32).toString('hex')

  if (token !== existing) {
    res.cookie(CSRF_COOKIE, token, csrfCookieOptions())
  }
  req.csrfToken = token
  next()
}

/**
 * Reject a state-changing admin POST whose form token does not match the
 * cookie.
 *
 * 400, not 401 or 403: the caller's session may be perfectly valid — the
 * request itself is malformed or forged, which is a bad request rather
 * than an authentication or authorisation failure.
 */
export function requireAdminCsrf(req: Request, res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[CSRF_COOKIE] as string | undefined
  const body = req.body as Record<string, unknown> | undefined
  const formTokenRaw = body?.[CSRF_FIELD]
  const formToken = typeof formTokenRaw === 'string' ? formTokenRaw : ''

  if (!cookieToken || formToken.length === 0) {
    res.status(400).send(renderCsrfFailure('Missing CSRF token.'))
    return
  }

  if (!tokensMatch(cookieToken, formToken)) {
    res.status(400).send(renderCsrfFailure('CSRF token mismatch.'))
    return
  }

  next()
}

function renderCsrfFailure(message: string): string {
  return `<!doctype html><meta charset="utf-8"><title>Request rejected</title>
<p>${message} Reload the page and try again.</p>
<p><a href="/api/admin/queue">Back to queue</a></p>`
}
