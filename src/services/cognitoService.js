const {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  InitiateAuthCommand,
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

const changeUserPassword = async (email, currentPassword, newPassword) => {
  // Verify current password by attempting Cognito auth
  try {
    await client.send(new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: process.env.COGNITO_CLIENT_ID,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: currentPassword,
      },
    }))
  } catch (err) {
    if (err.name === 'NotAuthorizedException') {
      throw new Error('Current password is incorrect.')
    }
    throw err
  }
  // Current password verified — set new password permanently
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
