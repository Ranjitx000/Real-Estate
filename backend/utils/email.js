import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

/**
 * Creates and returns a Nodemailer transporter based on environment configuration.
 * Supports standard SMTP (host, port, user, pass) or service shortcuts (e.g. Gmail).
 */
const createTransporter = () => {
  const service = process.env.EMAIL_SERVICE;
  const host = process.env.SMTP_HOST || process.env.EMAIL_HOST;
  const port = parseInt(process.env.SMTP_PORT || process.env.EMAIL_PORT || "587", 10);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || "").trim();
  let pass = (process.env.SMTP_PASS || process.env.EMAIL_PASS || "").trim();

  // If using Gmail, Google App Passwords have 4-character chunks with spaces; strip all spaces
  if (service && service.toLowerCase() === "gmail") {
    pass = pass.replace(/\s+/g, "");
  }

  if (service && user && pass) {
    return nodemailer.createTransport({
      service,
      auth: { user, pass },
    });
  }

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  }

  return null;
};

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Generates responsive, modern HTML template for password reset OTP email
 */
const getResetOtpEmailTemplate = ({ name, otp }) => {
  const recipientName = escapeHtml(name ? name : "User");
  const appName = escapeHtml(process.env.APP_NAME || "EstateVault");

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Reset OTP</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #0d0f12;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #e2e8f0;
    }
    .wrapper {
      width: 100%;
      table-layout: fixed;
      background-color: #0d0f12;
      padding: 40px 10px;
    }
    .container {
      max-width: 560px;
      margin: 0 auto;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 16px;
      padding: 36px 32px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
    }
    .brand {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.5px;
      color: #ffffff;
      margin-bottom: 24px;
      display: inline-block;
    }
    .brand-accent {
      color: #6366f1;
    }
    h1 {
      font-size: 20px;
      font-weight: 600;
      color: #f1f5f9;
      margin: 0 0 16px 0;
    }
    p {
      font-size: 14px;
      line-height: 1.6;
      color: #94a3b8;
      margin: 0 0 16px 0;
    }
    .otp-card {
      margin: 28px 0;
      padding: 24px;
      background: #0d1117;
      border: 1px dashed #4f46e5;
      border-radius: 12px;
      text-align: center;
    }
    .otp-code {
      font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
      font-size: 34px;
      font-weight: 700;
      letter-spacing: 8px;
      color: #818cf8;
      margin: 0;
    }
    .badge {
      display: inline-block;
      margin-top: 10px;
      padding: 4px 12px;
      font-size: 11px;
      font-weight: 500;
      color: #cbd5e1;
      background: rgba(99, 102, 241, 0.15);
      border-radius: 20px;
    }
    .warning {
      font-size: 13px;
      color: #94a3b8;
      border-left: 3px solid #6366f1;
      padding-left: 12px;
      margin: 20px 0;
      line-height: 1.5;
    }
    .footer {
      border-top: 1px solid #21262d;
      margin-top: 32px;
      padding-top: 20px;
      text-align: center;
      font-size: 12px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="brand">
        ${appName} <span class="brand-accent">Security</span>
      </div>

      <h1>Password Reset Request</h1>
      
      <p>Hello ${recipientName},</p>
      
      <p>We received a request to reset the password for your ${appName} account. Use the 6-digit verification code below to complete the reset process:</p>
      
      <div class="otp-card">
        <div class="otp-code">${otp}</div>
        <div class="badge">Valid for 10 minutes</div>
      </div>
      
      <div class="warning">
        <strong>Security Notice:</strong> Never share this OTP with anyone, including staff. If you did not request this password reset, please ignore this email or review your account security immediately.
      </div>

      <div class="footer">
        &copy; ${new Date().getFullYear()} ${appName}. All rights reserved.<br>
        This is an automated security message. Please do not reply directly to this email.
      </div>
    </div>
  </div>
</body>
</html>
`;
};

/**
 * Sends a password reset OTP email to the user.
 * Falls back to console output if SMTP credentials are not yet configured.
 *
 * @param {Object} options
 * @param {string} options.to - Recipient email address
 * @param {string} [options.name] - User's name
 * @param {string} options.otp - 6-digit OTP code
 * @returns {Promise<{success: boolean, simulated?: boolean, messageId?: string}>}
 */
export const sendPasswordResetOtpEmail = async ({ to, name, otp }) => {
  const from = process.env.EMAIL_FROM || `"${process.env.APP_NAME || "EstateVault"}" <noreply@estatevault.com>`;
  const subject = `Your Password Reset OTP: ${otp}`;
  const text = `Hello ${name || "User"},\n\nYour password reset verification code is: ${otp}\n\nThis code is valid for 10 minutes. If you did not request a password reset, please ignore this email.\n\nThank you,\n${process.env.APP_NAME || "EstateVault"}`;
  const html = getResetOtpEmailTemplate({ name, otp });

  const transporter = createTransporter();

  if (!transporter) {
    console.warn(
      `⚠️ [EMAIL_SERVICE] SMTP is not configured in backend/.env. Simulated sending OTP to ${to}:\n` +
      `   👉 OTP Code: ${otp} (valid for 10 minutes)\n` +
      `   👉 To send real emails, define EMAIL_USER & EMAIL_PASS (or SMTP_HOST, SMTP_PORT, etc.) in .env`
    );
    return {
      success: true,
      simulated: true,
      message: "SMTP not configured. OTP logged to server console.",
    };
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    console.log(`✅ [EMAIL_SERVICE] Password reset OTP sent successfully to ${to} (MessageId: ${info.messageId})`);
    return {
      success: true,
      simulated: false,
      messageId: info.messageId,
    };
  } catch (error) {
    console.error(`❌ [EMAIL_SERVICE] Failed to send email to ${to}:`, error.message);
    throw error;
  }
};

/**
 * Generates responsive, modern HTML template for email verification OTP
 */
const getVerificationOtpEmailTemplate = ({ name, otp, role }) => {
  const recipientName = escapeHtml(name ? name : "New Member");
  const appName = escapeHtml(process.env.APP_NAME || "EstateVault");
  const isAgent = role === "agent";
  const roleLabel = isAgent ? "Agent / Broker" : "Member";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your Email Address</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #0d0f12;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #e2e8f0;
    }
    .wrapper {
      width: 100%;
      table-layout: fixed;
      background-color: #0d0f12;
      padding: 40px 10px;
    }
    .container {
      max-width: 560px;
      margin: 0 auto;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 16px;
      padding: 36px 32px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
    }
    .brand {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.5px;
      color: #ffffff;
      margin-bottom: 24px;
      display: inline-block;
    }
    .brand-accent {
      color: ${isAgent ? "#10b981" : "#6366f1"};
    }
    .role-tag {
      display: inline-block;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      background: ${isAgent ? "rgba(16, 185, 129, 0.15)" : "rgba(99, 102, 241, 0.15)"};
      color: ${isAgent ? "#34d399" : "#a5b4fc"};
      border: 1px solid ${isAgent ? "rgba(16, 185, 129, 0.3)" : "rgba(99, 102, 241, 0.3)"};
      border-radius: 6px;
      margin-bottom: 16px;
    }
    h1 {
      font-size: 20px;
      font-weight: 600;
      color: #f1f5f9;
      margin: 0 0 16px 0;
    }
    p {
      font-size: 14px;
      line-height: 1.6;
      color: #94a3b8;
      margin: 0 0 16px 0;
    }
    .otp-card {
      margin: 28px 0;
      padding: 24px;
      background: #0d1117;
      border: 1px dashed ${isAgent ? "#059669" : "#4f46e5"};
      border-radius: 12px;
      text-align: center;
    }
    .otp-code {
      font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
      font-size: 36px;
      font-weight: 700;
      letter-spacing: 8px;
      color: ${isAgent ? "#34d399" : "#818cf8"};
      margin: 0;
    }
    .badge {
      display: inline-block;
      margin-top: 10px;
      padding: 4px 12px;
      font-size: 11px;
      font-weight: 500;
      color: #cbd5e1;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 20px;
    }
    .warning {
      font-size: 13px;
      color: #94a3b8;
      border-left: 3px solid ${isAgent ? "#10b981" : "#6366f1"};
      padding-left: 12px;
      margin: 20px 0;
      line-height: 1.5;
    }
    .footer {
      border-top: 1px solid #21262d;
      margin-top: 32px;
      padding-top: 20px;
      text-align: center;
      font-size: 12px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="brand">
        ${appName} <span class="brand-accent">${isAgent ? "Partner" : "Verification"}</span>
      </div>
      <div>
        <span class="role-tag">${roleLabel} Registration</span>
      </div>

      <h1>Verify Your Email Address</h1>
      
      <p>Hello ${recipientName},</p>
      
      <p>Thank you for signing up with ${appName}! To complete your registration and activate your account, please use the 6-digit verification code below:</p>
      
      <div class="otp-card">
        <div class="otp-code">${otp}</div>
        <div class="badge">Valid for 10 minutes</div>
      </div>
      
      <div class="warning">
        <strong>Security Notice:</strong> Never share this verification code with anyone. If you did not create an account on ${appName}, please ignore this email.
      </div>

      <div class="footer">
        &copy; ${new Date().getFullYear()} ${appName}. All rights reserved.<br>
        This is an automated verification email. Please do not reply directly to this message.
      </div>
    </div>
  </div>
</body>
</html>
`;
};

/**
 * Sends an email verification OTP to the user.
 *
 * @param {Object} options
 * @param {string} options.to - Recipient email address
 * @param {string} [options.name] - User's name
 * @param {string} options.otp - 6-digit OTP code
 * @param {string} [options.role] - Account role ('user', 'agent', etc.)
 * @returns {Promise<{success: boolean, simulated?: boolean, messageId?: string}>}
 */
export const sendVerificationOtpEmail = async ({ to, name, otp, role = "user" }) => {
  const from = process.env.EMAIL_FROM || `"${process.env.APP_NAME || "EstateVault"}" <noreply@estatevault.com>`;
  const subject = `Your Verification Code: ${otp} - ${process.env.APP_NAME || "EstateVault"}`;
  const text = `Hello ${name || "User"},\n\nThank you for signing up with ${process.env.APP_NAME || "EstateVault"}. Your 6-digit verification code is: ${otp}\n\nThis code is valid for 10 minutes. If you did not register for an account, please ignore this email.\n\nThank you,\n${process.env.APP_NAME || "EstateVault"}`;
  const html = getVerificationOtpEmailTemplate({ name, otp, role });

  const transporter = createTransporter();

  if (!transporter) {
    console.warn(
      `⚠️ [EMAIL_SERVICE] SMTP is not configured in backend/.env. Simulated sending Verification OTP to ${to}:\n` +
      `   👉 OTP Code: ${otp} (valid for 10 minutes)\n` +
      `   👉 Role: ${role}`
    );
    return {
      success: true,
      simulated: true,
      message: "SMTP not configured. Verification OTP logged to server console.",
    };
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    console.log(`✅ [EMAIL_SERVICE] Verification OTP sent successfully to ${to} (MessageId: ${info.messageId})`);
    return {
      success: true,
      simulated: false,
      messageId: info.messageId,
    };
  } catch (error) {
    console.error(`❌ [EMAIL_SERVICE] Failed to send verification email to ${to}:`, error.message);
    throw error;
  }
};
