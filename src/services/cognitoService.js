const {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  ListUsersCommand,
} = require('@aws-sdk/client-cognito-identity-provider');

const client = new CognitoIdentityProviderClient({
  region: process.env.COGNITO_REGION || process.env.AWS_REGION || 'ap-south-1',
  ...(process.env.COGNITO_AWS_ACCESS_KEY_ID && {
    credentials: {
      accessKeyId: process.env.COGNITO_AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.COGNITO_AWS_SECRET_ACCESS_KEY,
    },
  }),
});


const USER_POOL_ID = process.env.COGNITO_USER_POOL_ID;

const createCognitoUser = async ({ email, firstName, lastName }) => {
  const command = new AdminCreateUserCommand({
    UserPoolId: USER_POOL_ID,
    Username: email,
    UserAttributes: [
      { Name: 'email', Value: email },
      { Name: 'email_verified', Value: 'true' },
      { Name: 'given_name', Value: firstName },
      { Name: 'family_name', Value: lastName },
    ],
    DesiredDeliveryMediums: ['EMAIL'], // Cognito emails the temp password
  });
  return client.send(command);
};

const deleteCognitoUser = async (email) => {
  const command = new AdminDeleteUserCommand({
    UserPoolId: USER_POOL_ID,
    Username: email,
  });
  return client.send(command);
};

const disableCognitoUser = async (email) => {
  const command = new AdminDisableUserCommand({
    UserPoolId: USER_POOL_ID,
    Username: email,
  });
  return client.send(command);
};

const enableCognitoUser = async (email) => {
  const command = new AdminEnableUserCommand({
    UserPoolId: USER_POOL_ID,
    Username: email,
  });
  return client.send(command);
};

const listCognitoUsers = async () => {
  const command = new ListUsersCommand({ UserPoolId: USER_POOL_ID });
  return client.send(command);
};

module.exports = {
  createCognitoUser,
  deleteCognitoUser,
  disableCognitoUser,
  enableCognitoUser,
  listCognitoUsers,
};
