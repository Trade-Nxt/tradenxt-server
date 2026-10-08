/**
 * adminUser — named admin accounts for the review panel.
 *
 * Package B shipped with a SINGLE admin identity in env vars
 * (ADMIN_EMAIL + ADMIN_PASSWORD_HASH). That cannot express the two
 * accounts task 6 asks to seed, and a shared login makes the approvedBy
 * field on a quote meaningless — every approval looks the same.
 *
 * Passwords are bcrypt hashes, matching what adminAuth already verifies
 * against. No second hash strategy.
 *
 * The env account is NOT removed: adminAuth falls back to it when Mongo
 * is absent, so stub mode and any existing deployment keep working
 * unchanged. See adminAuth.verifyAdminCredentials.
 */

import mongoose, { Schema } from 'mongoose'

const COLLECTION = 'adminUser'

export interface AdminUserDoc {
  /** Login name, e.g. "salesops". Lowercased on write. */
  _id: string
  passwordHash: string
  createdAt: Date
  updatedAt: Date
}

const AdminUserSchema = new Schema<AdminUserDoc>(
  {
    _id: { type: String, required: true },
    passwordHash: { type: String, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { _id: false, versionKey: false, collection: COLLECTION }
)

export const AdminUser =
  (mongoose.models[COLLECTION] as mongoose.Model<AdminUserDoc>) ??
  mongoose.model<AdminUserDoc>(COLLECTION, AdminUserSchema)
