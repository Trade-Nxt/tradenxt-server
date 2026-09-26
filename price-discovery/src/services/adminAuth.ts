/**
 * Admin auth — separate JWT (locked decision, NOT tradenxt-platform's
 * session). MVP: a single admin account from env vars.
 *
 *   ADMIN_EMAIL          the login email
 *   ADMIN_PASSWORD_HASH  bcrypt hash of the password
 *   ADMIN_JWT_SECRET     signing secret for the session token
 *
 * The JWT is stored in an httpOnly, secure, sameSite=strict cookie with an
 * 8-hour TTL. `requireAdmin` decodes it and attaches `req.admin`, or 401s.
 */

import type { Request, Response, NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { mongoStatus } from '../db/mongo.js'
import { AdminUser } from '../db/models/AdminUser.js'

export const ADMIN_COOKIE = 'pd_admin'

export interface AdminPrincipal {
  id: string
  email: string
}

// Augment Express's Request with the authenticated admin.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      admin?: AdminPrincipal
    }
  }
}

/**
 * Seam for the account store, so credential checking is testable without
 * Mongo. Mirrors setLeadUpsertExecutor / setRateLimitStore.
 */
export type AdminUserLookup = (username: string) => Promise<{ passwordHash: string } | null>

async function mongoAdminUserLookup(
  username: string
): Promise<{ passwordHash: string } | null> {
  if (!mongoStatus.connected) return null
  return AdminUser.findById(username).lean<{ passwordHash: string } | null>()
}

let adminUserLookup: AdminUserLookup = mongoAdminUserLookup

export function setAdminUserLookup(next: AdminUserLookup): void {
  adminUserLookup = next
}

export function resetAdminUserLookup(): void {
  adminUserLookup = mongoAdminUserLookup
}

/**
 * Verify submitted credentials.
 *
 * Named accounts in `adminUser` are checked first; the single env account
 * remains as a fallback so stub mode and existing deployments keep
 * working. Both paths bcrypt-compare — no second hash strategy.
 *
 * bcrypt.compare runs even when the account does not exist, against a
 * throwaway hash, so a missing username and a wrong password take
 * comparable time and the response does not leak which was wrong.
 */
const ABSENT_ACCOUNT_HASH =
  '$2a$10$0000000000000000000000000000000000000000000000000000'

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<AdminPrincipal | null> {
  const name = username.trim().toLowerCase()

  const account = await adminUserLookup(name)
  if (account) {
    const ok = await bcrypt.compare(password, account.passwordHash)
    return ok ? { id: name, email: name } : null
  }

  // Fallback: the single env-configured account.
  if (!config.admin.email || !config.admin.passwordHash) {
    await bcrypt.compare(password, ABSENT_ACCOUNT_HASH).catch(() => false)
    return null
  }

  const emailOk = name === config.admin.email.toLowerCase()
  const passwordOk = await bcrypt.compare(password, config.admin.passwordHash)
  if (!emailOk || !passwordOk) return null
  return { id: config.admin.email, email: config.admin.email }
}

/** Sign a session JWT for the admin. */
export function signAdminToken(admin: AdminPrincipal): string {
  return jwt.sign({ sub: admin.id, email: admin.email }, config.admin.jwtSecret, {
    expiresIn: config.admin.sessionTtlSeconds,
  })
}

/** Cookie options shared by set/clear. */
export function adminCookieOptions() {
  return {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict' as const,
    maxAge: config.admin.sessionTtlSeconds * 1000,
    path: '/api/admin',
  }
}

/** Middleware: require a valid admin session or 401 → redirect to login. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[ADMIN_COOKIE] as string | undefined
  if (!token || !config.admin.jwtSecret) {
    return res.redirect('/api/admin/login')
  }
  try {
    // algorithms is pinned, not defaulted. Without it, jsonwebtoken will
    // verify whatever the TOKEN's header claims — so an attacker can send
    // alg=none with an empty signature, or alg=RS256 and have our HMAC
    // secret treated as an RSA public key. Both are algorithm confusion,
    // and both are closed by naming the one algorithm we ever issue.
    const decoded = jwt.verify(token, config.admin.jwtSecret, {
      algorithms: ['HS256'],
    }) as {
      sub: string
      email: string
    }
    req.admin = { id: decoded.sub, email: decoded.email }
    next()
  } catch {
    res.clearCookie(ADMIN_COOKIE, adminCookieOptions())
    return res.redirect('/api/admin/login')
  }
}
