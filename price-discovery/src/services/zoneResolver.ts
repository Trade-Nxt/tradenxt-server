/**
 * Zone resolution — pincode → zoneId.
 *
 * price-discovery owns zone logic because tradenxt-server does NOT
 * model zones (confirmed by the maintainer). One place needs this:
 *   1. Quote orchestrator — freezes zoneId on every rfqQuote for audit
 *
 * (An earlier revision also used this from a public price-range endpoint.
 *  Leadership dropped that feature — exact prices only appear in the
 *  emailed PDF post-OTP — so the only remaining consumer is the audit
 *  trail on frozen quotes. Still worth keeping as its own service so
 *  the DB-backed replacement stays a one-file change.)
 *
 * Scaffold uses a first-digit-of-pincode mock. In production, back this
 * onto a Mongo `zone` collection with proper coverage rules (multiple
 * pincode prefixes per zone, exceptions, service ranges). Async signature
 * is deliberate so the DB-backed replacement is a body-only change.
 */

export const ZONE_IDS = [
  'IN-NORTH',
  'IN-WEST',
  'IN-SOUTH',
  'IN-EAST',
  'IN-CENTRAL',
] as const

export type ZoneId = (typeof ZONE_IDS)[number]

export class InvalidPincodeError extends Error {
  readonly pincode: string
  constructor(pincode: string) {
    super(`Invalid delivery pincode: ${pincode || '(empty)'}`)
    this.name = 'InvalidPincodeError'
    this.pincode = pincode
  }
}

/**
 * Resolve a 6-digit Indian pincode to a zoneId.
 *
 * Throws {@link InvalidPincodeError} on non-6-digit input. Controllers
 * validate format before calling, so this is a defensive guard rather
 * than the primary validation path.
 *
 * TODO(prod): replace body with `db.collection('zone').findOne({...})`.
 */
export async function resolveZoneForPincode(pincode: string): Promise<ZoneId> {
  if (!/^\d{6}$/.test(pincode)) {
    throw new InvalidPincodeError(pincode)
  }
  const first = pincode[0]
  if (first === '1') return 'IN-NORTH'
  if (first === '4') return 'IN-WEST'
  if (first === '5' || first === '6') return 'IN-SOUTH'
  if (first === '7') return 'IN-EAST'
  return 'IN-CENTRAL'
}
