# Rebase playbook — Package A + Package B

For: Arin · Est. 2–4 hours · Ask before force-pushing anything you're unsure about.

---

## 1. What went wrong and why we're rebasing

Both `feat/package-a-mongoose` and `feat/package-b-admin` were built from a copy of the project folder rather than a branch off `main`, so git sees them as **orphan histories** — they share no commit with `main` at all. You can check this yourself: `git diff main...origin/feat/package-a-mongoose` fails with *"no merge base"*.

The practical consequence is that merging either branch as-is wouldn't combine the two sets of work, it would **replace** `main` with your snapshot — deleting `CLAUDE.md`, both test suites, `src/services/idempotencyStore.ts`, and reverting `mailer.ts` and `config.ts` to their pre-task-1 state. That's roughly 1,000 lines of shipped, verified work gone.

Rather than trying to rebase an orphan history (git can't, without a common ancestor to replay onto), the clean path is: **new branches off current `main`, with your genuinely-new files copied across**. Your Mongoose models and the entire admin panel transfer over almost untouched. A few pieces need porting by hand because they're tangled up in files that `main` now also owns — those are called out explicitly below.

None of this is a reflection on the code itself. The models and the admin panel are good work; they just need to sit on top of `main` instead of beside it.

---

## 2. What to preserve from your old branches

These are yours, they're valuable, and they're coming across:

- **Mongoose models** — `src/db/models/RfqQuote.ts`, `Lead.ts`, `RfqOtp.ts`, `MailQueue.ts`, `RateLimitBucket.ts`, `IdempotencyRecord.ts`. Data models are the part `main` has none of.
- **Mongoose connection setup** — `src/db/mongo.ts`.
- **Your `MongoMailQueueStore` logic** — specifically the single-`findOneAndUpdate` claim. That approach is *better* than what's on `main`; see §6a for the one bug and §4 step 4 for why it needs porting rather than copying.
- **Your Mongo rate-limit logic** — same story, see §6c.
- **Package B admin panel, all of it** — `src/controllers/adminController.ts`, `src/views/adminHtml.ts`, `src/services/adminAuth.ts`, the JWT signing/verification, the cookie config, and the admin route wiring.

---

## 3. What to DROP from your old branches

Not because it's bad, but because `main` already has a newer answer to the same problem:

- **Your idempotency middleware** (`src/middleware/idempotency.ts`). Task 3 shipped a more complete one on `main`: reserve-then-settle (the key is claimed *before* the handler runs, so two concurrent double-clicks can't both get through), a `requestHash` so key reuse with a different body is caught, an explicit in-flight state, and non-2xx responses releasing the reservation instead of caching a failure for 24h. Your version caches every status, including 400s. **Instead:** implement `MongoIdempotencyStore` against the interface already sitting at `src/services/idempotencyStore.ts` — the class is there as a stub that throws, waiting for you.
- **Any change to `src/services/mailer.ts`.** Task 1 shipped transport dispatch (stub / nodemailer / zeptomail) and it's verified against live Zoho SMTP. Don't touch this file at all.
- **Any change to `src/services/mailQueue.ts`.** Task 2 shipped the worker, the enqueue-on-failure path and the backoff schedule. You plug a store into it (§6e); you don't modify it.
- **Any change to `src/config.ts` that isn't your Mongo/admin config.** Tasks 1–3 added `mail.*`, `mailQueue.*` and `idempotency.*` blocks. Add your `admin.*` block alongside them — don't overwrite the file.

---

## 4. Step-by-step: rebase Package A

```bash
# 1. Sync main so you're starting from the real current state
git fetch origin
git checkout main
git pull --ff-only origin main

# 2. Fresh branch off main — this is the step that was missed last time
git checkout -b feat/package-a-mongoose-v2 main

# 3. Copy the files that transfer cleanly, straight from your old branch.
#    `git checkout <branch> -- <path>` pulls one file across without
#    merging any history.
git checkout origin/feat/package-a-mongoose -- src/db/models/RfqQuote.ts
git checkout origin/feat/package-a-mongoose -- src/db/models/Lead.ts
git checkout origin/feat/package-a-mongoose -- src/db/models/RfqOtp.ts
git checkout origin/feat/package-a-mongoose -- src/db/models/MailQueue.ts
git checkout origin/feat/package-a-mongoose -- src/db/models/RateLimitBucket.ts
git checkout origin/feat/package-a-mongoose -- src/db/models/IdempotencyRecord.ts
git checkout origin/feat/package-a-mongoose -- src/db/mongo.ts
git checkout origin/feat/package-a-mongoose -- src/services/leadService.ts

# 4. Check what you just staged before going further
git status
git diff --cached --stat
```

### Step 4 continued — the three files you must port by hand

**Do not `git checkout` these.** On your old branch your Mongo implementations live *inside* files that `main` now owns, so copying the file would wipe out task 1/2/3 work:

| What you want | Where it lives on your branch | Why you can't just copy it |
|---|---|---|
| `MongoMailQueueStore` | inside `src/services/mailQueue.ts` | that file is task 2's worker on `main` |
| Mongo rate-limit logic | inside `src/services/rateLimit.ts` | `main`'s version has no store seam yet |
| Mongo idempotency logic | inside `src/middleware/idempotency.ts` | dropped entirely — see §3 |

So: **create new files** and move the class bodies into them.

```bash
# Read your old implementations without checking them out
git show origin/feat/package-a-mongoose:src/services/mailQueue.ts > /tmp/old-mailqueue.ts
git show origin/feat/package-a-mongoose:src/services/rateLimit.ts > /tmp/old-ratelimit.ts
```

Then create `src/db/stores/mongoMailQueueStore.ts` and paste your `MongoMailQueueStore` class into it.

**Heads up — it won't compile as-is.** Your store implements your own `MailQueueStore` interface; `main` has a different one. Specifically:

- Your interface: `enqueue`, `claimDue`, `markSent`, `markFailed`, with `MailJob = { id, kind, payload, attempts }`
- `main`'s interface (`src/services/mailQueue.ts`): `insert`, `claimDue`, `update`, `findActiveByQuoteId`, `recoverStale`, `list`, `get`, with `MailJob` holding the full message (`to`, `subject`, `html`, `attachment`, `nextAttemptAt`, `lockedAt`, `status`, …)
- Your backoff is linear (`BACKOFF_BASE_MS * attempts`); `main`'s is 1m → 5m → 15m → 1h → 6h and lives in the worker, not the store

Your `claimDue` body is the valuable part and ports over nearly verbatim (with the §6a fix). The rest is adapting method names and field shapes to `main`'s interface. Read `InMemoryMailQueueStore` in `src/services/mailQueue.ts` — it's the reference implementation, and your Mongo version needs to behave identically.

```bash
# 5. Fix the required bugs — see §6, all of them
# 6. Typecheck
npx tsc --noEmit

# 7. Run the existing suites. These MUST pass — they're testing the
#    task 2 / task 3 behaviour your stores are plugging into.
npm run test:mail-queue     # expect 16/16
npm run test:idempotency    # expect 19/19

# 8. Commit in logical chunks, then push
git add -A
git commit -m "Package A: Mongoose models, connection, and Mongo-backed stores"
git push -u origin feat/package-a-mongoose-v2
```

First push of a new branch doesn't need `--force-with-lease`. If you later rewrite commits on it, use `git push --force-with-lease` — never bare `--force`, which will silently discard someone else's work if they've pushed in the meantime.

---

## 5. Step-by-step: rebase Package B

Package B stacks on A, same as before:

```bash
git checkout -b feat/package-b-admin-v2 feat/package-a-mongoose-v2

# The admin panel transfers cleanly — these files don't exist on main,
# so there's nothing to conflict with.
git checkout origin/feat/package-b-admin -- src/controllers/adminController.ts
git checkout origin/feat/package-b-admin -- src/views/adminHtml.ts
git checkout origin/feat/package-b-admin -- src/services/adminAuth.ts
```

Then by hand, because these files exist on both sides:

- `src/routes.ts` — add the `adminRoutes(r)` call. Don't copy the file; `main`'s version has the idempotency guards on `/rfq/start` and `/rfq/verify`.
- `src/index.ts` — add `cookieParser()` and `express.urlencoded()`. Don't copy the file; `main`'s version starts the mail-queue worker (§6e) and you must keep that.
- `src/config.ts` — add your `admin` block. Don't copy the file.
- `package.json` — add `bcryptjs`, `jsonwebtoken`, `cookie-parser` and their `@types`. Don't copy the file.
- `.env.example` — add `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_JWT_SECRET`, `ADMIN_SESSION_TTL_SECONDS`.

Then wire the cache middleware (§7), typecheck, run both suites, and push.

---

## 6. Bugs to fix during the rebase

### a. `claimDue` never recovers a crashed worker

Your filter is `status: 'pending'`, but a job whose worker died mid-send is sitting at `status: 'sending'` — so the `$or` stale-lock clause can never match anything. (A `pending` job always has `lockedAt: null` anyway.) Nothing else in the codebase resets `sending` → `pending`, so **today those jobs are stranded forever**.

Fixed filter:

```js
const staleCutoff = new Date(now.getTime() - STALE_LOCK_MS)

await MailQueue.findOneAndUpdate(
  {
    nextAttemptAt: { $lte: now },
    $or: [
      // never started, or released after a failed attempt
      { status: 'pending' },
      // started but the worker died — lock has gone stale
      { status: 'sending', lockedAt: { $lt: staleCutoff } },
    ],
  },
  {
    $set: { status: 'sending', lockedAt: now, updatedAt: now },
    $inc: { attempts: 1 },
  },
  { returnDocument: 'after', sort: { nextAttemptAt: 1 } }
)
```

The rest of your implementation is right, and charging `attempts` at claim time (rather than after the send) is exactly correct — it means a crash burns one attempt instead of looping forever.

### b. `MongoIdempotencyStore.reserve` must be insert-and-catch, not find-then-insert

`findById` followed by a later write is a race: two concurrent requests both find nothing and both proceed, which is the precise double-submit this whole mechanism exists to prevent. The unique index on `key` is what makes it safe — let the database reject the loser:

```ts
async reserve(record: IdempotencyRecord): Promise<ReserveResult> {
  try {
    await IdempotencyRecord.create({ ...record })
    return { created: true, record }
  } catch (err) {
    // 11000 = duplicate key. Someone else reserved it first — that's not
    // an error, it's the answer: hand back the record that won.
    if ((err as { code?: number }).code === 11000) {
      const existing = await IdempotencyRecord.findOne({ key: record.key }).lean()
      if (existing) return { created: false, record: toRecord(existing) }
    }
    throw err
  }
}
```

`InMemoryIdempotencyStore` in `src/services/idempotencyStore.ts` is the reference for what every method should do — match its semantics exactly, including expired records reading as absent. The interface's doc comments spell out the Mongo query each method should become.

### c. Mongo rate limiter must be a single `findOneAndUpdate`

Currently `findById` then `updateOne` — same race class as (b), lower stakes (a few requests slip past the limit) but the fix is cheap:

```ts
const updated = await RateLimitBucket.findOneAndUpdate(
  { _id: key, expiresAt: { $gt: now } },
  {
    $inc: { count: 1 },
    $setOnInsert: { expiresAt: new Date(now.getTime() + WINDOW_MS) },
  },
  { upsert: true, returnDocument: 'after' }
).lean()

return updated.count > limitPerHour
```

**Note:** `main`'s `src/services/rateLimit.ts` has no store interface — it's a plain in-memory `Map`. So unlike the mail queue and idempotency, there's no seam waiting for you. Either add one mirroring `MailQueueStore`'s shape, or gate on `mongoStatus.connected` inside the existing functions. Either is fine; say which you picked in the PR description.

### d. TTL indexes

| Collection | Index | Retention |
|---|---|---|
| `idempotencyKeys` | `{ expiresAt: 1 }, { expireAfterSeconds: 0 }` | 24h — comes from the record's own `expiresAt` value |
| `rfqOtp` | `{ expiresAt: 1 }, { expireAfterSeconds: 0 }` | 10min — from `OTP_EXPIRES_IN_SECONDS` |
| `mailQueue` | **no TTL for now** | keeping dead-letter history for admin review |

`expireAfterSeconds: 0` means "delete at the time stored in this field", not "delete after zero seconds" — the retention lives in the value you write, not the index. You already had both of these right on the old branch; just carry them over.

### e. The mail queue is built but never used

This is the big one. On your old branch nothing ever calls `mailQueue()` — no enqueue, no drain, no `setInterval` anywhere in `src/`. `deliverQuote` still throws on send failure and `rfqController` still carries the comment *"Gap #3: mail-send retry is not implemented"*. So the storage layer and the atomic claim are both built, and neither runs.

On `main` the wiring already exists — task 2 added it:

- `deliverQuote` in `src/services/quoteOrchestrator.ts` catches a send failure and calls `enqueueMail(...)`
- `startMailQueueWorker()` is called in `src/index.ts` and ticks every 60s

So all you need is to make the Mongo store the active one when Mongo is up:

```ts
// wherever you establish the connection (src/db/mongo.ts or src/index.ts)
if (mongoStatus.connected) {
  setMailQueueStore(new MongoMailQueueStore())
  setIdempotencyStore(new MongoIdempotencyStore())
}
```

**Keep the `startMailQueueWorker()` call in `src/index.ts`.** If you overwrite that file with your old version, the queue stops draining and you've re-introduced the bug.

---

## 7. Package B additions

**Cache-Control on admin responses.** `GET /admin/queue` and `GET /admin/quote/:quoteRef` render prices into HTML and currently send no cache headers — only the PDF route sets `no-store`. `CLAUDE.md`'s price-confidentiality carve-out permits prices on authenticated admin routes *on condition* they can't be cached by an intermediary, so this needs closing.

A `src/middleware/noCacheAdmin.ts` is being added to `main` in a separate commit. **Check it exists before you wire it** (`git fetch origin && git show origin/main:src/middleware/noCacheAdmin.ts`) — if it's not there yet, ping Sarthak rather than writing your own. Once it's on `main`, it's a one-liner in the admin router, applied alongside `requireAdmin` so every authenticated admin response gets it:

```ts
r.use('/admin', noCacheAdmin)   // exact placement per that file's doc comment
```

**Not in scope for this rebase:** rate limiting on `/admin/login`, pinning `jwt.verify` to `algorithms: ['HS256']`, and CSRF tokens on the admin forms. All three are real and all three are logged in `CLAUDE.md` under "Deferred work" — they're a separate task, so don't let them expand this one.

---

## 8. Contract additions

`shared/api-contracts.ts` is shared with the frontend repo, so the rule is **additive only**:

- Add any error codes your admin flows throw.
- Do **not** remove, rename or renumber anything already on `main`. Your old branch's copy predates tasks 1–3 and is missing `IDEMPOTENCY_KEY_CONFLICT`, `IDEMPOTENCY_REQUEST_IN_PROGRESS` and `RfqVerifyRequest.idempotencyKey?` — don't let a copy-paste drop them.
- Call out the change in your PR description so the frontend copy can be synced.

---

## 9. Verification checklist before pushing

- [ ] `git log main..HEAD --oneline` shows only your commits, no surprise merge commits
- [ ] `git diff main --stat` — files touched match your intent, **nothing deleted you didn't mean to delete**
- [ ] `npx tsc --noEmit` exits 0
- [ ] `npm run test:mail-queue` → 16/16
- [ ] `npm run test:idempotency` → 19/19
- [ ] `git diff main -- src/services/mailer.ts src/services/idempotencyStore.ts` is **empty**
- [ ] `git diff main -- src/config.ts` shows only your `admin` block added, no existing blocks changed
- [ ] `startMailQueueWorker()` still present in `src/index.ts`
- [ ] Cache-Control middleware wired on the admin router

That second checkbox is the one that matters most. `git diff main --stat` showing deletions in `CLAUDE.md`, `tests/` or `src/services/` means something got copied over wholesale — stop and re-check before pushing.

---

## 10. When to ask for help

Ping Sarthak on WhatsApp rather than pushing, if:

- **A conflict lands in `mailer.ts`, `idempotency.ts`, `config.ts` or `mailQueue.ts`.** These have task 1/2/3 versions on `main` that should generally win — but "generally" isn't "always", and the resolution needs a two-minute call, not a guess. `CLAUDE.md` classes these as *design* conflicts rather than text conflicts for exactly this reason.
- **Any git error mentioning "no merge base"** or "unrelated histories". That means you're back on the old branches; stop and re-read §1.
- **A tsc error you can't decode in 15 minutes.** Most of them here will be your store's shape vs `main`'s interface — paste the error, it's usually a two-line fix.

---

## 11. Time

**2–4 hours** if the file mechanics go smoothly. Longer if you hit the conflicts in §10 — the store porting in §4 is the part most likely to eat time, since it's genuine adaptation rather than copying.

Don't rush the force-push. A bad one costs us tasks 1–3, and re-doing the SMTP verification alone is an afternoon. If anything about the diff looks wrong, it's cheaper to ask than to push and revert.
