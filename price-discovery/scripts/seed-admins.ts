/**
 * Seed the two named admin accounts.
 *
 *   npx tsx --env-file=.env scripts/seed-admins.ts
 *
 * Reads one password per line from STDIN, in the order the accounts are
 * listed below. Passwords come from stdin and nowhere else — not argv,
 * which lands in shell history and `ps`, and not the environment, which
 * leaks into child processes and crash dumps.
 *
 *   printf 'first-password\nsecond-password\n' | npx tsx --env-file=.env scripts/seed-admins.ts
 *
 * Idempotent: run it again with new passwords and the hashes are
 * replaced. Nothing is printed but the usernames and "seeded" — never a
 * password, never a hash.
 */

import { createInterface } from 'node:readline'
import bcrypt from 'bcryptjs'
import { connectMongo, disconnectMongo, mongoStatus } from '../src/db/mongo.ts'
import { AdminUser } from '../src/db/models/AdminUser.ts'

/** Account order here is the order passwords are read from stdin. */
const ACCOUNTS = ['salesops', 'techops'] as const

const BCRYPT_ROUNDS = 10

function fail(message: string): never {
  process.stderr.write(`seed-admins: ${message}\n`)
  process.exit(1)
}

/** Read exactly `count` non-empty lines from stdin. */
async function readPasswords(count: number): Promise<string[]> {
  if (process.stdin.isTTY) {
    process.stderr.write(
      `seed-admins: reading ${count} passwords from stdin, one per line, in this order: ${ACCOUNTS.join(', ')}\n`
    )
  }

  const rl = createInterface({ input: process.stdin })
  const lines: string[] = []
  for await (const line of rl) {
    lines.push(line)
    if (lines.length === count) break
  }
  rl.close()

  if (lines.length < count) {
    fail(
      `expected ${count} passwords on stdin (one per line, for ${ACCOUNTS.join(', ')}), got ${lines.length}`
    )
  }

  lines.forEach((pw, i) => {
    if (pw.trim().length === 0) fail(`password for ${ACCOUNTS[i]} is empty`)
  })

  return lines
}

async function main(): Promise<void> {
  const passwords = await readPasswords(ACCOUNTS.length)

  await connectMongo()
  if (!mongoStatus.connected) {
    fail('no Mongo connection — set MONGO_URI and try again')
  }

  const now = new Date()

  for (const [i, username] of ACCOUNTS.entries()) {
    const passwordHash = await bcrypt.hash(passwords[i], BCRYPT_ROUNDS)

    // Single atomic upsert — no find-then-insert, so two operators
    // running this at once cannot both try to create the same account.
    await AdminUser.updateOne(
      { _id: username },
      {
        $set: { passwordHash, updatedAt: now },
        $setOnInsert: { _id: username, createdAt: now },
      },
      { upsert: true }
    )
  }

  await disconnectMongo()

  process.stdout.write(`${ACCOUNTS.join('\n')}\nseeded\n`)
}

main().catch((err: Error) => {
  fail(err.message)
})
