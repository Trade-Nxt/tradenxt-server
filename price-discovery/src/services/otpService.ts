/**
 * OTP generation, storage, and verification.
 *
 * Mongo-backed (`rfqOtp`, TTL index on expiresAt) when connected, so
 * restarts don't wipe pending verifications and replicas share state.
 * Falls back to the in-memory Map in stub mode. Exported signatures
 * (`createOtp`, `verifyOtp`) are unchanged so controllers don't change.
 *
 * The code is stored as a bcrypt hash, never in plaintext. Anyone with
 * read access to the database could otherwise verify any RFQ in flight
 * — the OTP is the whole gate on a buyer's identity here. The plaintext
 * exists only long enough to be emailed; after that only the hash
 * survives, so it cannot be recovered from Mongo for testing either.
 * Tests read the code from the stub mailer's log line instead.
 */

import { randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { config } from '../config.js'
import { mongoStatus } from '../db/mongo.js'
import { RfqOtp } from '../db/models/RfqOtp.js'
import type { RfqStartRequest } from '../../shared/api-contracts.js'

interface OtpRecord {
  rfqId: string
  codeHash: string
  expiresAt: number
  payload: RfqStartRequest
  used: boolean
}

const store = new Map<string, OtpRecord>()

/** Same cost factor the admin password hashes use. */
const BCRYPT_ROUNDS = 10

export interface PreparedOtp {
  rfqId: string
  /** Plaintext, for the email only. Never persisted. */
  code: string
  expiresIn: number
  /** Write the record. Call only once the code has actually been sent. */
  commit: () => Promise<void>
}

/**
 * Mint an OTP without storing it yet.
 *
 * Persistence is deferred to `commit()` so the caller can send the mail
 * first. Writing the row before the send left an orphan record behind
 * whenever the mail failed: the request 500'd, no code ever reached the
 * buyer, and a row sat in rfqOtp until its TTL swept it. Those rows also
 * counted against the OTP the buyer would get on a retry.
 */
export async function prepareOtp(input: {
  email: string
  payload: RfqStartRequest
}): Promise<PreparedOtp> {
  const rfqId = randomUUID()
  const code = generateCode(config.otp.length)
  const codeHash = await bcrypt.hash(code, BCRYPT_ROUNDS)
  const expiresIn = config.otp.expiresInSeconds
  const expiresAtMs = Date.now() + expiresIn * 1000

  const commit = async (): Promise<void> => {
    if (mongoStatus.connected) {
      await RfqOtp.create({
        _id: rfqId,
        codeHash,
        email: input.email,
        payload: input.payload,
        used: false,
        expiresAt: new Date(expiresAtMs),
        createdAt: new Date(),
      })
    } else {
      store.set(rfqId, {
        rfqId,
        codeHash,
        expiresAt: expiresAtMs,
        payload: input.payload,
        used: false,
      })
    }
  }

  return { rfqId, code, expiresIn, commit }
}

/**
 * Mint and store in one step.
 *
 * Retained for callers that have nothing to do between the two. The RFQ
 * start path deliberately does NOT use this — it sends the mail between
 * minting and committing.
 */
export async function createOtp(input: {
  email: string
  payload: RfqStartRequest
}): Promise<{ rfqId: string; code: string; expiresIn: number }> {
  const prepared = await prepareOtp(input)
  await prepared.commit()
  return { rfqId: prepared.rfqId, code: prepared.code, expiresIn: prepared.expiresIn }
}

export type VerifyResult =
  | { status: 'ok'; payload: RfqStartRequest }
  | { status: 'invalid' }
  | { status: 'expired' }

export async function verifyOtp(rfqId: string, code: string): Promise<VerifyResult> {
  if (mongoStatus.connected) {
    const rec = await RfqOtp.findById(rfqId).lean<{
      codeHash: string
      used: boolean
      expiresAt: Date
      payload: RfqStartRequest
    } | null>()
    if (!rec) return { status: 'invalid' }
    if (rec.used) return { status: 'invalid' }
    if (Date.now() > rec.expiresAt.getTime()) return { status: 'expired' }
    if (!(await bcrypt.compare(code, rec.codeHash))) return { status: 'invalid' }

    // Single-use: claim atomically. If already claimed, treat as invalid.
    const claimed = await RfqOtp.findOneAndUpdate(
      { _id: rfqId, used: false },
      { $set: { used: true } }
    ).lean()
    if (!claimed) return { status: 'invalid' }

    return { status: 'ok', payload: rec.payload }
  }

  const rec = store.get(rfqId)
  if (!rec) return { status: 'invalid' }
  if (rec.used) return { status: 'invalid' }
  if (Date.now() > rec.expiresAt) return { status: 'expired' }
  if (!(await bcrypt.compare(code, rec.codeHash))) return { status: 'invalid' }

  rec.used = true
  return { status: 'ok', payload: rec.payload }
}

function generateCode(length: number): string {
  const max = 10 ** length
  const bytes = randomBytes(6)
  const n = Number(BigInt('0x' + bytes.toString('hex')) % BigInt(max))
  return n.toString().padStart(length, '0')
}

// constantTimeEq removed — bcrypt.compare is itself constant-time over
// the hash, so a hand-rolled string comparison is no longer needed.
