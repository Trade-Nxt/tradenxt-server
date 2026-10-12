/**
 * Date formatting for anything a person reads.
 *
 * Stored timestamps are UTC and stay UTC — that is the correct data
 * model and nothing here changes it. But the buyer, the quote and the
 * business are all in India, so every rendered date is the Indian
 * calendar date.
 *
 * Deployments run on UTC. Without an explicit timeZone a quote raised at
 * 01:33 IST renders the previous day, on the PDF (fixed in 9f3436c) and
 * in the admin panel (same bug, same shape). Both now come through here,
 * so they cannot drift apart again.
 *
 * Only the numeric parts come from Intl; month names come from the table
 * below. Asking a locale for a short month name returns "Sept" for
 * September on current ICU — four characters in a PDF column sized for
 * three, and liable to shift again on the next ICU update.
 */

export const IST_TIME_ZONE = 'Asia/Kolkata'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Built once at module scope. Constructing a DateTimeFormat is expensive
 * and the admin queue formats one per row.
 */
const IST_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

interface IstParts {
  day: number
  month: number
  year: number
  hour: number
  minute: string
  dayPeriod: string
}

function istParts(d: Date): IstParts {
  const parts = IST_PARTS.formatToParts(d)
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    day: Number(pick('day')),
    month: Number(pick('month')),
    year: Number(pick('year')),
    hour: Number(pick('hour')),
    minute: pick('minute'),
    dayPeriod: pick('dayPeriod').toLowerCase(),
  }
}

/**
 * An unparseable value is echoed back rather than thrown on or printed
 * as "Invalid Date". A quotation with an odd-looking date still reaches
 * the buyer; one that fails to render does not.
 */
function parse(value: Date | string): Date | null {
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** → "15 Sep 2026", read in IST. */
export function formatIstDate(value: Date | string): string {
  const d = parse(value)
  if (!d) return String(value)
  const p = istParts(d)
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`
}

/** → "15 Sep 2026, 1:54 pm", read in IST. */
export function formatIstDateTime(value: Date | string): string {
  const d = parse(value)
  if (!d) return String(value)
  const p = istParts(d)
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod}`
}
