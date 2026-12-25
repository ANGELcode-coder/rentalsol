import crypto from 'node:crypto';

const SIGNATURE_HEADERS = [
  'x-webhook-signature',
  'x-payment-signature',
  'x-hub-signature-256',
  'x-campay-signature',
  'x-orange-signature',
  'x-mtn-signature'
];

const TIMESTAMP_HEADERS = ['x-webhook-timestamp', 'x-timestamp', 'x-campay-timestamp'];

export function readSignatureHeader(headers = {}) {
  for (const name of SIGNATURE_HEADERS) {
    const value = headers[name] || headers[name.toLowerCase()];
    if (value) return String(value);
  }
  return '';
}

export function readTimestampHeader(headers = {}) {
  for (const name of TIMESTAMP_HEADERS) {
    const value = headers[name] || headers[name.toLowerCase()];
    if (value) return String(value);
  }
  return '';
}

export function verifyWebhookTimestamp(timestampHeader, maxSkewSec = 300, nowMs = Date.now()) {
  if (!timestampHeader) return true;
  const raw = String(timestampHeader).trim();
  let tsMs = Number(raw);
  if (!Number.isFinite(tsMs)) {
    const parsed = Date.parse(raw);
    if (!Number.isFinite(parsed)) return false;
    tsMs = parsed;
  } else if (tsMs < 1e12) {
    tsMs *= 1000;
  }
  const skewMs = Math.abs(nowMs - tsMs);
  return skewMs <= Number(maxSkewSec) * 1000;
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
  // Buffer.from(hex) silently drops a trailing half-byte, so require even-length hex.
  if (provided.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(provided)) return false;

  const expected = signWebhookPayload(rawBody, secret);
  const providedBuf = Buffer.from(provided, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Constant-time comparison for Orange Money notif_token values.
 * Fails closed when either side is missing or the lengths differ.
 */
export function verifyNotifToken(provided, stored) {
  if (!provided || !stored) return false;
  const providedBuf = Buffer.from(String(provided), 'utf8');
  const storedBuf = Buffer.from(String(stored), 'utf8');
  if (providedBuf.length === 0 || providedBuf.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, storedBuf);
}

/**
 * Manual / sandbox confirmation is allowed for admins, or when sandbox mode is on.
 * Production defaults sandbox off unless PAYMENT_SANDBOX is explicitly enabled.
 */
export function canManuallyConfirmPayment({ role, paymentSandbox }) {
  if (role === 'admin') return true;
  return Boolean(paymentSandbox);
}
