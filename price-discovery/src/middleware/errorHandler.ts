import type { Request, Response, NextFunction } from 'express'
import { ErrorCodes } from '../../shared/api-contracts.js'

/**
 * Last-resort error handler. Everything a controller throws lands here.
 * Never leak stack traces to the client.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
) {
  // eslint-disable-next-line no-console
  console.error('[pd:error]', err)

  if (res.headersSent) return

  res.status(500).json({
    error: ErrorCodes.INTERNAL,
    message: 'Something went wrong. Please try again.',
  })
}
