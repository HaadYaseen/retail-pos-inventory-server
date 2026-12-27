const nodemailer = require('nodemailer');
const sgMail = require('@sendgrid/mail');

// Use an environment variable or a configuration setting to choose the email service
const useSendGrid = process.env.USE_SENDGRID === 'true';
const smtpMail = process.env.SMTP_MAIL;
const smtpPass = process.env.SMTP_PASS;
const getCredentials = () => ({
    host: 'smtp.hostinger.com',
    port: 587, // Hostinger uses 465 for SSL or 587 for TLS
    secure: false, // True for 465, false for 587
    auth: {
        user: smtpMail,
        pass: smtpPass
    }
});

// Add SendGrid API Key
if (useSendGrid) {
    sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

const setTemplate = (title, otp) => {
    return `<!DOCTYPE html>
  <html>
  <head>
  <title>${title}</title>
  </head>
  <body style="background-color: #F5F5F5; color: #333; font-family: Arial, sans-serif; margin: 0; padding: 0;">
    <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 20px auto; background: #FFF; border: 1px solid #ddd;">
      <tr>
        <td style="background-color: #CA1701; padding: 10px; text-align: center; border-bottom: 3px solid #CA1701;">
         
        </td>
      </tr>
      <tr>
        <td style="padding: 20px; text-align: center;">
          <h1 style="color: #CA1701;">${title}?</h1>
          <h3>Your One Time Password (OTP)</h3>
          <p style="color: #333; font-family: Arial, sans-serif;">Hello there we are pleased to have you on board. You can use following OTP to verify your email address. The OTP will expire in 30 minutes</p>
          <p style="font-size: 25px; text-decoration: underline; background: #F5F5F5; padding: 8px; font-weight: bold; color: #CA1701; margin: 20px 0;">${otp}</p>
        </td>
      </tr>
      <tr>
        <td style="background-color: #F5F5F5; color: #333; padding: 10px; font-size: 12px; text-align: center;">
          &copy; Ropstam. All rights reserved.
          <br>
          <a href="your-privacy-policy-url" style="color: #CA1701; text-decoration: none;">Privacy Policy</a> | <a href="your-terms-url" style="color: #CA1701; text-decoration: none;">Terms of Conditions</a>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
};

const setTemplateForNotification = (userId, productId, message) => {
    return `
  <html>
    <head>
      <style>
        body {
          font-family: Arial, sans-serif;
          background-color: #f4f4f4;
          padding: 20px;
        }
        .container {
          max-width: 600px;
          background: white;
          padding: 20px;
          border-radius: 10px;
          box-shadow: 0px 0px 10px rgba(0, 0, 0, 0.1);
        }
        h2 {
          color: #333;
        }
        .message {
          background: #f9f9f9;
          padding: 10px;
          border-left: 4px solid #007bff;
          margin-top: 10px;
        }
        .footer {
          margin-top: 20px;
          font-size: 12px;
          color: gray;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <h2>📢 New Claim Submitted</h2>
        <p>A new claim has been added for <strong>Product ID: ${productId}</strong>.</p>
        <p><strong>User ID:</strong> ${userId}</p>
        <div class="message">
          <strong>Message:</strong> ${message}
        </div>
        <p class="footer">This is an automated notification. Please do not reply.</p>
      </div>
    </body>
  </html>
  `;
};

const sendEmail = async (emailDetails) => {
    if (useSendGrid) {
        // Use SendGrid to send the email
        try {
            await sgMail.send(emailDetails);
        } catch (error) {
            throw new Error('Error sending email');
        }
    } else {
        // Use Nodemailer to send the email
        try {
            const transporter = nodemailer.createTransport(getCredentials());
            await transporter.sendMail(emailDetails);
        } catch (error) {
            console.log('Error sending email via nodemailer', error);
            throw new Error('Error sending email');
        }
    }
};

const sendEmailToUserWithOTP = async (email, otp) => {
    const html = setTemplate('Verify your email address', otp);
    const emailDetails = {
        from: process.env.SMTP_MAIL,
        to: email,
        subject: 'Email Verification',
        html
    };

    await sendEmail(emailDetails);
};

const sendEmailNotification = async (userId, productId, message, email) => {
    const html = setTemplateForNotification(userId, productId, message);
    const emailDetails = {
        from: process.env.SMTP_MAIL,
        to: email,
        subject: `Notification for claim on product ${productId}`,
        html
    };

    await sendEmail(emailDetails);
};

// Similarly update sendEmailToUserWithPassword and sendEmailToNewlyVerifiedUser

const MAIL_HANDLER = {
    sendEmailToUserWithOTP,
    sendEmailNotification
};

module.exports = MAIL_HANDLER;
