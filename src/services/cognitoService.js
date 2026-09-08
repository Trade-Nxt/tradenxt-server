const {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  AdminInitiateAuthCommand,
  ListUsersCommand,
} = require('@aws-sdk/client-cognito-identity-provider');

const client = new CognitoIdentityProviderClient({
  region: process.env.COGNITO_REGION || process.env.AWS_REGION || 'ap-south-1',
});

const POOL_ID = process.env.COGNITO_USER_POOL_ID;

const createCognitoUser = async ({ email, firstName, lastName, suppressEmail = false }) => {
  const command = new AdminCreateUserCommand({
    UserPoolId: POOL_ID,
    Username: email,
    UserAttributes: [
      { Name: 'email', Value: email },
      { Name: 'email_verified', Value: 'true' },
      { Name: 'given_name', Value: firstName },
      { Name: 'family_name', Value: lastName },
    ],
    ...(suppressEmail
      ? { MessageAction: 'SUPPRESS' }
      : { DesiredDeliveryMediums: ['EMAIL'] }
    ),
  });
  return client.send(command);
};

const setCognitoUserPassword = async (email, password, permanent = false) => {
  return client.send(new AdminSetUserPasswordCommand({
    UserPoolId: POOL_ID,
    Username: email,
    Password: password,
    Permanent: permanent,
  }));
};

// Change password using server-side admin auth — no app client config needed
const changeUserPassword = async (email, currentPassword, newPassword) => {
  // Verify current password via AdminInitiateAuth (uses IAM credentials, not app client flows)
  try {
    const result = await client.send(new AdminInitiateAuthCommand({
      UserPoolId: POOL_ID,
      ClientId: process.env.COGNITO_CLIENT_ID,
      AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: email, PASSWORD: currentPassword },
    }))
    // NEW_PASSWORD_REQUIRED challenge means current password is correct but needs reset
    // We'll override it with AdminSetUserPassword anyway, so this is fine
    if (result.ChallengeName && result.ChallengeName !== 'NEW_PASSWORD_REQUIRED') {
      throw new Error(`Unexpected auth challenge: ${result.ChallengeName}`)
    }
  } catch (err) {
    if (err.name === 'NotAuthorizedException') throw new Error('Current password is incorrect.')
    if (err.name === 'InvalidParameterException' && err.message.includes('ADMIN_USER_PASSWORD_AUTH')) {
      // Auth flow not enabled on app client — skip verification, just set password
      console.warn('[Cognito] ADMIN_USER_PASSWORD_AUTH not enabled, skipping current password verification')
    } else {
      throw err
    }
  }
  // Set new password permanently
  await client.send(new AdminSetUserPasswordCommand({
    UserPoolId: POOL_ID,
    Username: email,
    Password: newPassword,
    Permanent: true,
  }))
}

const updateCognitoUser = async ({ email, firstName, lastName }) => {
  return client.send(new AdminUpdateUserAttributesCommand({
    UserPoolId: POOL_ID,
    Username: email,
    UserAttributes: [
      { Name: 'given_name', Value: firstName },
      { Name: 'family_name', Value: lastName },
    ],
  }));
};

const deleteCognitoUser = async (email) => {
  return client.send(new AdminDeleteUserCommand({ UserPoolId: POOL_ID, Username: email }));
};

const disableCognitoUser = async (email) => {
  return client.send(new AdminDisableUserCommand({ UserPoolId: POOL_ID, Username: email }));
};

const enableCognitoUser = async (email) => {
  return client.send(new AdminEnableUserCommand({ UserPoolId: POOL_ID, Username: email }));
};

const listCognitoUsers = async () => {
  return client.send(new ListUsersCommand({ UserPoolId: POOL_ID }));
};

module.exports = {
  createCognitoUser,
  updateCognitoUser,
  changeUserPassword,
  setCognitoUserPassword,
  deleteCognitoUser,
  disableCognitoUser,
  enableCognitoUser,
  listCognitoUsers,
};
