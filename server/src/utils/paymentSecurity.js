import crypto from 'node:crypto';

const SIGNATURE_HEADERS = [
  'x-webhook-signature',
  'x-payment-signature',
  'x-hub-signature-256'
];

export function readSignatureHeader(headers = {}) {
  for (const name of SIGNATURE_HEADERS) {
    const value = headers[name] || headers[name.toLowerCase()];
    if (value) return String(value);
  }
  return '';
}

export function signWebhookPayload(rawBody, secret) {
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ''), 'utf8');
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

/**
 * Constant-time HMAC check. Fails closed when the secret, body, or signature is missing.
 */
export function verifyWebhookSignature(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader || rawBody === undefined || rawBody === null) {
    return false;
  }

  const provided = String(signatureHeader).replace(/^sha256=/i, '').trim();
  if (!/^[0-9a-fA-F]+$/.test(provided)) return false;

  const expected = signWebhookPayload(rawBody, secret);
  const providedBuf = Buffer.from(provided, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Manual / sandbox confirmation is allowed for admins, or when sandbox mode is on.
 * Production defaults sandbox off unless PAYMENT_SANDBOX is explicitly enabled.
 */
export function canManuallyConfirmPayment({ role, paymentSandbox }) {
  if (role === 'admin') return true;
  return Boolean(paymentSandbox);
}
