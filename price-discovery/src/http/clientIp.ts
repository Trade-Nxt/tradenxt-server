/**
 * Client IP resolution, shared by everything that needs to identify a
 * caller.
 *
 * Extracted in task 5 because two copies had already drifted: the rate
 * limiter guarded against an empty X-Forwarded-For, the controller did
 * not, so an empty header yielded '' there instead of falling back to
 * the socket address. A consent audit and a rate-limit bucket disagreeing
 * about who the caller is would be a bad way to find that out.
 *
 * ── Trust boundary ───────────────────────────────────────────
 * X-Forwarded-For is client-supplied. Believing it unconditionally means
 * anyone can send a different value on every request and walk past every
 * per-IP rate limit, and the consent audit records whatever they typed.
 * The header is only meaningful when a proxy WE control overwrote it.
 *
 * So the header is honoured only when the connection came from a proxy
 * listed in TRUST_PROXY_LIST. Otherwise it is ignored entirely and the
 * socket address wins. Default is an empty list — trust nothing — because
 * the failure mode of being too trusting is silent, and the failure mode
 * of being too strict is a rate limit that groups users behind a proxy
 * together, which is visible and fixable.
 */

import type { Request } from 'express'
import { config } from '../config.js'

/** Dev escape hatch: honour X-Forwarded-For from anyone. Warns at boot. */
export const TRUST_ALL = 'trust-all'

export function trustsAllProxies(): boolean {
  return config.trustProxy.includes(TRUST_ALL)
}

/**
 * Strip the IPv4-mapped IPv6 prefix Node reports for IPv4 connections,
 * so `::ffff:127.0.0.1` compares equal to `127.0.0.1`.
 */
function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  let out = 0
  for (const part of parts) {
    const n = Number(part)
    if (!Number.isInteger(n) || n < 0 || n > 255) return null
    out = (out << 8) | n
  }
  return out >>> 0
}

/**
 * Does `ip` fall inside `entry`?
 *
 * `entry` is an exact address or an IPv4 CIDR. IPv6 is matched exactly
 * only — an IPv6 load balancer should be listed by address, which is the
 * common case anyway, and a half-correct IPv6 CIDR parser is worse than
 * none when it decides who to trust.
 */
function ipMatches(ip: string, entry: string): boolean {
  const target = normalizeIp(ip)
  const rule = normalizeIp(entry)

  if (!rule.includes('/')) return target === rule

  const [range, bitsRaw] = rule.split('/')
  const bits = Number(bitsRaw)
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false

  const targetInt = ipv4ToInt(target)
  const rangeInt = ipv4ToInt(range)
  if (targetInt === null || rangeInt === null) return false

  // A /0 shift by 32 is undefined in JS, so handle it explicitly.
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return (targetInt & mask) === (rangeInt & mask)
}

/** Is the immediate peer a proxy we allow to speak for someone else? */
export function isTrustedProxy(remoteAddress: string | undefined): boolean {
  if (config.trustProxy.length === 0) return false
  if (trustsAllProxies()) return true
  if (!remoteAddress) return false
  return config.trustProxy.some((entry) => ipMatches(remoteAddress, entry))
}

export function clientIp(req: Request): string {
  const socketIp = req.socket.remoteAddress

  // Only a trusted peer gets to tell us who the real client is.
  if (isTrustedProxy(socketIp)) {
    const xff = req.headers['x-forwarded-for']
    if (typeof xff === 'string' && xff.length > 0) {
      const first = xff.split(',')[0].trim()
      if (first.length > 0) return normalizeIp(first)
    }
  }

  return socketIp ? normalizeIp(socketIp) : 'unknown'
}
