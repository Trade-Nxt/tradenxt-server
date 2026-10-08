/**
 * Price discovery module entry point.
 *
 * Two modes:
 *   1. Standalone dev server — `npm run dev` inside this folder
 *   2. Mounted inside tradenxt — the main app does `app.use('/api', pdRouter)`
 *
 * The exported `router` supports mode 2. The `pathToFileURL` block
 * handles mode 1. Using pathToFileURL rather than string concatenation
 * so the check works on Windows (drive letters, backslashes, spaces
 * in paths all get URL-encoded correctly).
 */

// MUST be first. config.ts reads process.env at import time, and ESM
// evaluates imports in source order, so .env has to be loaded before any
// module that reads it. Booting used to require a `set -a; source .env`
// shell prefix; forget it and the process came up on defaults —
// localhost Mongo, stub mailer, no captcha — with nothing to say so.
import 'dotenv/config'

import { pathToFileURL } from 'node:url'
import express from 'express'
import cookieParser from 'cookie-parser'
import { config } from './config.js'
import { routes } from './routes.js'
import { errorHandler } from './middleware/errorHandler.js'
import { startMailQueueWorker } from './services/mailQueue.js'
import { connectMongo, disconnectMongo } from './db/mongo.js'
import { validateBootConfig } from './config/validateBootConfig.js'
import { trustsAllProxies } from './http/clientIp.js'

const router = express.Router()
// cookie-parser: the admin panel's JWT session cookie (Package B).
router.use(cookieParser())
router.use(express.json({ limit: '128kb' }))
// urlencoded: the admin login + approve/reject forms post form-encoded bodies.
router.use(express.urlencoded({ extended: false }))
routes(router)
router.use(errorHandler)

// Gap #3 — drains quotation mail that failed its inline send. Started for
// both modes: mounted inside tradenxt the queue still needs draining. The
// call is idempotent and the timer is unref'd, so a host app that imports
// this router more than once is fine.
startMailQueueWorker()

export default router

// ─── Standalone dev-server mode ────────────────────────────────
// Only runs when this file is the process entry — not when imported.
const entryUrl = pathToFileURL(process.argv[1]).href
if (import.meta.url === entryUrl) {
  const app = express()

  // Keep Express's own req.ip in step with our clientIp() trust boundary,
  // so any middleware reading req.ip agrees with the rate limiter.
  app.set('trust proxy', trustsAllProxies() ? true : config.trustProxy)

  app.use('/api', router)

  // Refuse to start on a configuration that is certain to fail later.
  // Better an operator reads a startup error than a real user meets a 500.
  validateBootConfig()

  // Connect Mongo BEFORE listening so persistence is ready on first request.
  // In dev without MONGO_URI this resolves immediately in stub mode. On
  // connect, db/mongo swaps in the Mongo-backed idempotency + mail-queue
  // stores (Package A).
  await connectMongo()

  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`price-discovery listening on http://localhost:${config.port}`)
  })

  // Graceful shutdown on SIGTERM/SIGINT.
  const shutdown = async () => {
    // eslint-disable-next-line no-console
    console.log('[shutdown] closing server + Mongo…')
    server.close(async () => {
      await disconnectMongo()
      process.exit(0)
    })
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}
