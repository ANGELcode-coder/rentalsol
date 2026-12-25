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

/**
 * Dispatch a password-reset email. Never returns or logs the raw token.
 * When SMTP is unset, logs a non-sensitive skip message and resolves.
 */
export async function sendPasswordResetEmail({ to, token }) {
  if (!to || !token) return { sent: false, skipped: true };

  if (!isSmtpConfigured()) {
    console.info('[mail] SMTP is not configured; password reset email was not sent');
    return { sent: false, skipped: true };
  }

  const resetUrl = `${config.frontendUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;

  try {
    const transporter = createTransport();
    await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject: 'SMOOTH password reset',
      text: `Reset your SMOOTH password using this link (valid for 1 hour):\n\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
      html: `<p>Reset your SMOOTH password using this link (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, ignore this email.</p>`
    });
    return { sent: true, skipped: false };
  } catch (err) {
    console.error('[mail] password reset dispatch failed:', err.message);
    return { sent: false, skipped: false };
  }
}
