// Email client — AWS SES via SMTP (Nodemailer)
const transporter = require('../config/sesTransport');
const { logger } = require('../middleware/errorHandler');

const sendEmail = async (to, subject, html, text = null, cc = [], attachments = [], replyTo = null) => {
  try {
    const mailOptions = {
      from: `"${process.env.SMTP_FROM_NAME}" <${process.env.SMTP_FROM_EMAIL}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, '')
    };
    if (cc.length > 0) mailOptions.cc = cc;
    if (attachments.length > 0) mailOptions.attachments = attachments;
    if (replyTo) mailOptions.replyTo = replyTo;
    const result = await transporter.sendMail(mailOptions);
    return result;
  } catch (error) {
    logger.error(`[EmailService] sendMail failed: ${error.message}`, { to, subject, cc, stack: error.stack });
    throw error;
  }
};

const sendWelcomeEmail = async (customerEmail, customerName, loginCredentials) => {
  const subject = 'Welcome to TradeNXT ™ - Your Account is Ready';
  const html = `
    <h2>Welcome to TradeNXT ™, ${customerName}!</h2>
    <p>Your enterprise account has been successfully created.</p>
    <h3>Login Credentials:</h3>
    <p><strong>Email:</strong> ${loginCredentials.email}</p>
    <p><strong>Temporary Password:</strong> ${loginCredentials.password}</p>
    <p>Please log in and change your password immediately.</p>
    <p>Best regards,<br>TradeNXT ™ Team</p>
  `;

  return sendEmail(customerEmail, subject, html);
};

const sendOnboardingStepEmail = async (customerEmail, stepName, customerName) => {
  const subject = `TradeNXT ™ Onboarding - ${stepName} Completed`;
  const html = `
    <h2>Onboarding Progress Update</h2>
    <p>Dear ${customerName},</p>
    <p>You have successfully completed: <strong>${stepName}</strong></p>
    <p>Continue with your onboarding process to access all TradeNXT ™ features.</p>
    <p>Best regards,<br>TradeNXT ™ Team</p>
  `;

  return sendEmail(customerEmail, subject, html);
};

const sendUserCreatedEmail = async (userEmail, userName, password, customerName) => {
  const subject = 'TradeNXT ™ Account Created';
  const html = `
    <h2>Your TradeNXT ™ Account</h2>
    <p>Dear ${userName},</p>
    <p>An account has been created for you at ${customerName}.</p>
    <h3>Login Credentials:</h3>
    <p><strong>Email:</strong> ${userEmail}</p>
    <p><strong>Temporary Password:</strong> ${password}</p>
    <p>Please log in and change your password.</p>
    <p>Best regards,<br>TradeNXT ™ Team</p>
  `;

  return sendEmail(userEmail, subject, html);
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendOnboardingStepEmail,
  sendUserCreatedEmail
};