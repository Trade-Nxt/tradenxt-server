const { EmailClient } = require('@azure/communication-email');

// Configure Azure Communication Services with fallback
let emailClient = null;
try {
  if (process.env.AZURE_COMMUNICATION_CONNECTION_STRING) {
    emailClient = new EmailClient(process.env.AZURE_COMMUNICATION_CONNECTION_STRING);
  }
} catch (error) {
  console.log('Email service not configured, emails will be logged instead');
}

const sendEmail = async (to, subject, html, text = null) => {
  if (!emailClient) {
    console.log(`Email would be sent to: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Content: ${html}`);
    return { status: 'logged' };
  }

  const emailMessage = {
    senderAddress: process.env.EMAIL_FROM,
    content: {
      subject: subject,
      html: html,
      plainText: text || html.replace(/<[^>]*>/g, '') // Strip HTML for text version
    },
    recipients: {
      to: [{ address: to }]
    }
  };

  try {
    const poller = await emailClient.beginSend(emailMessage);
    const result = await poller.pollUntilDone();
    return result;
  } catch (error) {
    throw new Error(`Email sending failed: ${error.message}`);
  }
};

const sendWelcomeEmail = async (customerEmail, customerName, loginCredentials) => {
  const subject = 'Welcome to TradeNXT - Your Account is Ready';
  const html = `
    <h2>Welcome to TradeNXT, ${customerName}!</h2>
    <p>Your enterprise account has been successfully created.</p>
    <h3>Login Credentials:</h3>
    <p><strong>Email:</strong> ${loginCredentials.email}</p>
    <p><strong>Temporary Password:</strong> ${loginCredentials.password}</p>
    <p>Please log in and change your password immediately.</p>
    <p>Best regards,<br>TradeNXT Team</p>
  `;

  return sendEmail(customerEmail, subject, html);
};

const sendOnboardingStepEmail = async (customerEmail, stepName, customerName) => {
  const subject = `TradeNXT Onboarding - ${stepName} Completed`;
  const html = `
    <h2>Onboarding Progress Update</h2>
    <p>Dear ${customerName},</p>
    <p>You have successfully completed: <strong>${stepName}</strong></p>
    <p>Continue with your onboarding process to access all TradeNXT features.</p>
    <p>Best regards,<br>TradeNXT Team</p>
  `;

  return sendEmail(customerEmail, subject, html);
};

const sendUserCreatedEmail = async (userEmail, userName, password, customerName) => {
  const subject = 'TradeNXT Account Created';
  const html = `
    <h2>Your TradeNXT Account</h2>
    <p>Dear ${userName},</p>
    <p>An account has been created for you at ${customerName}.</p>
    <h3>Login Credentials:</h3>
    <p><strong>Email:</strong> ${userEmail}</p>
    <p><strong>Temporary Password:</strong> ${password}</p>
    <p>Please log in and change your password.</p>
    <p>Best regards,<br>TradeNXT Team</p>
  `;

  return sendEmail(userEmail, subject, html);
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendOnboardingStepEmail,
  sendUserCreatedEmail
};