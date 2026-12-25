import nodemailer from 'nodemailer';
import { config } from '../config/index.js';

export function isSmtpConfigured() {
  return Boolean(config.smtp.host && config.smtp.from);
}

function createTransport() {
  const auth =
    config.smtp.user && config.smtp.pass
      ? { user: config.smtp.user, pass: config.smtp.pass }
      : undefined;

  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth
  });
}

function logDevFallback(event, details) {
  if (config.env === 'production') {
    console.info(`[notify] ${event} skipped; SMTP is not configured`);
    return;
  }
  console.info(`[notify] ${event} (dev fallback, SMTP unset)`, details);
}

/**
 * Send a transactional email. Never logs secrets or raw reset tokens.
 */
export async function sendEmail({ to, subject, text, html }) {
  if (!to || !subject) return { sent: false, skipped: true };

  if (!isSmtpConfigured()) {
    logDevFallback('email', { to, subject });
    return { sent: false, skipped: true };
  }

  try {
    const transporter = createTransport();
    await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject,
      text,
      html
    });
    return { sent: true, skipped: false };
  } catch (err) {
    console.error('[notify] email dispatch failed:', err.message);
    return { sent: false, skipped: false };
  }
}

/**
 * Dispatch a password-reset email. Never returns or logs the raw token.
 */
export async function sendPasswordResetEmail({ to, token }) {
  if (!to || !token) return { sent: false, skipped: true };

  if (!isSmtpConfigured()) {
    if (config.env === 'production') {
      console.info('[mail] SMTP is not configured; password reset email was not sent');
    } else {
      console.info('[mail] SMTP is not configured; password reset email was not sent', { to });
    }
    return { sent: false, skipped: true };
  }

  const resetUrl = `${config.frontendUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to,
    subject: 'SMOOTH password reset',
    text: `Reset your SMOOTH password using this link (valid for 1 hour):\n\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
    html: `<p>Reset your SMOOTH password using this link (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, ignore this email.</p>`
  });
}
