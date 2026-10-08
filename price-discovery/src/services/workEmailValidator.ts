/**
 * Work-email validation — light strictness, per Nildari Sir.
 *
 * Wholesale quotations go to businesses. A buyer using a personal mailbox
 * is either not the buyer we serve or has not told us who they work for,
 * and either way the quotation has nowhere useful to land. This turns
 * that into a check at the front door rather than a surprise at the
 * admin review queue.
 *
 * "Light" is the operative word. We reject two named categories —
 * consumer mailbox providers and throwaway inboxes — and accept
 * everything else. We do NOT require an MX record, a corporate TLD, or a
 * domain that resembles the company name: any of those would reject real
 * small businesses, and a false rejection here costs a customer while a
 * false acceptance costs one admin glance.
 *
 * Consumer and disposable are reported separately even though both are
 * currently refused the same way. They are different situations — a
 * Gmail buyer is a real person who may simply not have thought about it,
 * a Mailinator buyer is avoiding attribution — and the day we want to
 * treat them differently (nudge one, block the other outright), the
 * classifier already says which is which.
 */

import {
  isConsumerEmail,
  isDisposableEmail,
  normalizeDomain,
} from '../data/consumerEmailDomains.js'

export type EmailClass = 'work' | 'consumer' | 'disposable' | 'invalid'

/**
 * Does the address have a usable local part?
 *
 * Domain extraction is `normalizeDomain`'s job and is not duplicated
 * here; this only covers what it does not look at — that something
 * precedes the `@`. `@acme.com` has a perfectly good domain and is still
 * not an address.
 */
function hasLocalPart(email: string): boolean {
  let value = email.trim()
  const angled = value.match(/<([^>]*)>\s*$/)
  if (angled) value = angled[1].trim()

  const at = value.lastIndexOf('@')
  if (at <= 0) return false
  return value.slice(0, at).trim().length > 0
}

/**
 * Classify an email address.
 *
 * Disposable is checked before consumer: a domain that somehow appeared
 * in both lists is the more serious of the two, and reporting it as
 * merely "consumer" would understate it.
 */
export function classify(email: string): EmailClass {
  if (typeof email !== 'string') return 'invalid'

  const domain = normalizeDomain(email)
  if (domain === '' || !hasLocalPart(email)) return 'invalid'

  if (isDisposableEmail(email)) return 'disposable'
  if (isConsumerEmail(email)) return 'consumer'
  return 'work'
}

/** Copy shown to a buyer who used a personal or throwaway address. */
export const WORK_EMAIL_REQUIRED_MESSAGE =
  'Please use your work email — personal accounts (Gmail, Yahoo, etc.) are not eligible for wholesale quotations.'
