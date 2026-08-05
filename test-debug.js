const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env.local') });

console.log('HOST:', process.env.SES_SMTP_HOST);
console.log('PORT:', process.env.SES_SMTP_PORT);
console.log('USER:', process.env.SES_SMTP_USERNAME);
console.log('PASS len:', process.env.SES_SMTP_PASSWORD?.length);

const nodemailer = require('nodemailer');
const transporter = nodemailer.createTransport({
  host: process.env.SES_SMTP_HOST,
  port: 587,
  secure: false,
  requireTLS: true,
  auth: {
    user: process.env.SES_SMTP_USERNAME,
    pass: process.env.SES_SMTP_PASSWORD
  }
});

transporter.sendMail({
  from: 'hello@procurai.tech',
  to: 'manvirsaini512@gmail.com',
  subject: 'TradeNXT SES Debug Test',
  text: 'If you receive this, SES is working.'
}).then(info => {
  console.log('SUCCESS');
  console.log('messageId:', info.messageId);
  console.log('response:', info.response);
  console.log('accepted:', JSON.stringify(info.accepted));
  console.log('rejected:', JSON.stringify(info.rejected));
  process.exit(0);
}).catch(err => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
