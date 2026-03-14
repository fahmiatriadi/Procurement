import nodemailer from "nodemailer";

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT ?? "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === "true";

  if (!host || !user || !pass) {
    console.warn("[email] SMTP not configured — SMTP_HOST, SMTP_USER, SMTP_PASS are required.");
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

const FROM_EMAIL = process.env.SMTP_FROM_EMAIL ?? "noreply@procurex.app";
const FROM_NAME = process.env.SMTP_FROM_NAME ?? "ProcureX System";
const APP_NAME = "ProcureX";

export async function sendPasswordResetEmail(opts: {
  to: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<{ ok: boolean; error?: string }> {
  const transporter = getTransporter();
  if (!transporter) {
    return { ok: false, error: "Email service is not configured on this server." };
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Your Password</title>
  <style>
    body { margin: 0; padding: 0; background: #f4f6f8; font-family: 'Segoe UI', Arial, sans-serif; }
    .wrapper { max-width: 560px; margin: 40px auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.08); }
    .header { background: #1e3a5f; padding: 32px 40px; text-align: center; }
    .header h1 { margin: 0; color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: 0.5px; }
    .body { padding: 36px 40px; }
    .body p { margin: 0 0 16px; color: #374151; font-size: 15px; line-height: 1.6; }
    .btn-wrap { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: #1e3a5f; color: #ffffff !important; text-decoration: none; padding: 14px 36px; border-radius: 8px; font-size: 15px; font-weight: 600; letter-spacing: 0.3px; }
    .link-alt { font-size: 12px; color: #6b7280; word-break: break-all; margin-top: 8px; }
    .divider { border: none; border-top: 1px solid #e5e7eb; margin: 24px 0; }
    .footer { padding: 20px 40px; background: #f9fafb; text-align: center; }
    .footer p { margin: 0; font-size: 12px; color: #9ca3af; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>${APP_NAME} — Password Reset</h1>
    </div>
    <div class="body">
      <p>Hi,</p>
      <p>We received a request to reset the password for your <strong>${APP_NAME}</strong> account. Click the button below to set a new password:</p>
      <div class="btn-wrap">
        <a class="btn" href="${opts.resetUrl}">Reset My Password</a>
      </div>
      <p class="link-alt">Or copy this link into your browser:<br />${opts.resetUrl}</p>
      <hr class="divider" />
      <p>This link will expire in <strong>${opts.expiresInMinutes} minutes</strong>.</p>
      <p>If you did not request a password reset, you can safely ignore this email. Your password will not be changed.</p>
    </div>
    <div class="footer">
      <p>${APP_NAME} — Vendor &amp; Procurement Control System<br />This is an automated message, please do not reply.</p>
    </div>
  </div>
</body>
</html>`;

  try {
    await transporter.sendMail({
      from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
      to: opts.to,
      subject: `[${APP_NAME}] Reset Your Password`,
      html,
      text: `Reset your ${APP_NAME} password by visiting this link:\n${opts.resetUrl}\n\nThis link expires in ${opts.expiresInMinutes} minutes. If you did not request this, ignore this email.`,
    });
    return { ok: true };
  } catch (err: any) {
    console.error("[email] Failed to send password reset email:", err.message);
    return { ok: false, error: err.message };
  }
}
