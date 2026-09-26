/**
 * Cloudflare Turnstile server-side verification.
 * Docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 *
 * Stub mode when TURNSTILE_SECRET is not set — returns true so local
 * development isn't blocked. NEVER ship without the secret set.
 */

import { config, isRealMode } from '../config.js'

export async function verifyCaptcha(
  token: string,
  clientIp: string
): Promise<boolean> {
  if (!isRealMode.captcha) {
    // eslint-disable-next-line no-console
    console.log('[captcha:stub] accepting token without verification')
    return true
  }

  const form = new URLSearchParams()
  form.set('secret', config.turnstile.secret!)
  form.set('response', token)
  form.set('remoteip', clientIp)

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  })

  if (!res.ok) return false

  const data = (await res.json()) as { success: boolean; 'error-codes'?: string[] }
  return data.success === true
}
