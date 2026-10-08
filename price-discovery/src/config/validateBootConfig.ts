/**
 * Boot-time configuration checks.
 *
 * Kept out of config.ts, which carries the task-1/2/3/4 blocks other work
 * is not supposed to disturb.
 *
 * The rule here is: a misconfiguration that WILL fail should fail at
 * boot, loudly, naming the variable — not at the first request that
 * happens to need it. An operator reading a startup error fixes it in a
 * minute; the same fault surfacing later as a 500 on a real user's
 * request costs an incident.
 */

import { config } from '../config.js'
import { TRUST_ALL, trustsAllProxies } from '../http/clientIp.js'

/**
 * Throw unless the process is configured well enough to serve.
 *
 * ADMIN_JWT_SECRET is the first of these. Without it, credentials verify
 * correctly and then `jwt.sign` throws
 * `secretOrPrivateKey must have a value`, so the admin sees a 500 with no
 * hint that a variable is missing. `requireAdmin` already treated an
 * empty secret as "not signed in"; the login path did not.
 */
export function validateBootConfig(): void {
  const problems: string[] = []

  if (!config.admin.jwtSecret) {
    problems.push('ADMIN_JWT_SECRET is required. Set it in .env before boot.')
  }

  if (problems.length > 0) {
    throw new Error(problems.join('\n'))
  }

  // Not fatal — it is a legitimate local-testing setting — but it must be
  // impossible to leave on by accident without seeing it in the log.
  if (trustsAllProxies()) {
    // eslint-disable-next-line no-console
    console.warn(
      `[config] TRUST_PROXY_LIST is set to '${TRUST_ALL}': X-Forwarded-For is honoured from ANY ` +
        'caller, so per-IP rate limits and consent IPs can be spoofed. Local testing only.'
    )
  }
}
