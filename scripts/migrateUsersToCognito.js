/**
 * One-time migration script: creates all existing central_admin and branch_admin
 * users in the web portal Cognito User Pool with a temp password (permanent: false).
 * Users will be prompted to set a new password on their first login.
 *
 * Run: node scripts/migrateUsersToCognito.js
 */

require('dotenv').config({ path: '.env.local' })
const mongoose = require('mongoose')
const { createCognitoUser, setCognitoUserPassword } = require('../src/services/cognitoService')

const TEMP_PASSWORD = 'TradeNXT@Migrate2025!'
const WEB_POOL_ID = process.env.WEB_COGNITO_USER_POOL_ID || process.env.COGNITO_USER_POOL_ID

const User = require('../src/models/User')

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI)
  console.log('Connected to MongoDB')

  const users = await User.find({
    role: { $in: ['central_admin', 'branch_admin'] },
    cognitoMigrated: { $ne: true },
    isActive: true,
    email: { $exists: true, $ne: null },
  }).select('_id email firstName lastName role')

  console.log(`Found ${users.length} users to migrate`)

  let success = 0, failed = 0

  for (const user of users) {
    try {
      // Create user in Cognito — suppress email (no temp password email sent)
      await createCognitoUser({
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        userPoolId: WEB_POOL_ID,
        suppressEmail: true,
      })

      // Set temp password — permanent: false forces new password on first login
      await setCognitoUserPassword(user.email, TEMP_PASSWORD, false, WEB_POOL_ID)

      // Mark migrated in MongoDB
      await User.findByIdAndUpdate(user._id, { cognitoMigrated: true })

      console.log(`✅ ${user.email} (${user.role})`)
      success++
    } catch (err) {
      if (err.name === 'UsernameExistsException') {
        // Already in Cognito — just mark as migrated
        await User.findByIdAndUpdate(user._id, { cognitoMigrated: true })
        console.log(`⚠️  ${user.email} already exists in Cognito — marked migrated`)
        success++
      } else {
        console.error(`❌ ${user.email}: ${err.message}`)
        failed++
      }
    }
  }

  console.log(`\nDone. ✅ ${success} migrated, ❌ ${failed} failed`)
  await mongoose.disconnect()
}

migrate().catch(err => {
  console.error('Migration failed:', err)
  process.exit(1)
})
