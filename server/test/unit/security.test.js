import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeRegex, regexContains } from '../../src/utils/escapeRegex.js';
import {
  canManuallyConfirmPayment,
  signWebhookPayload,
  verifyWebhookSignature,
  verifyWebhookTimestamp
} from '../../src/utils/paymentSecurity.js';
import { detectCameroonOperator, isValidCameroonMobile } from '../../src/services/payments/phone.js';
import { nextPaymentStatus } from '../../src/services/payments/status.js';
import { assertSeedAllowed } from '../../src/utils/seedGuard.js';
import { parseCorsOrigins, resolveJwtSecret, redactMongoUri } from '../../src/config/index.js';
import { resolveUploadVisibility, canAccessUpload } from '../../src/controllers/upload.controller.js';

describe('regex escaping', () => {
  it('escapes metacharacters used in MongoDB $regex', () => {
    assert.equal(escapeRegex('.*+?(douala)[a]'), '\\.\\*\\+\\?\\(douala\\)\\[a\\]');
  });

  it('caps overly long input', () => {
    const escaped = escapeRegex('a'.repeat(200));
    assert.equal(escaped.length, 80);
  });

  it('builds a case-insensitive contains matcher', () => {
    assert.deepEqual(regexContains('Akwa'), { $regex: 'Akwa', $options: 'i' });
  });
});

describe('payment security helpers', () => {
  const secret = 'unit_webhook_secret';
  const body = Buffer.from(JSON.stringify({ ref: 'PAY-1', status: 'success' }));

  it('accepts a valid HMAC signature', () => {
    const signature = signWebhookPayload(body, secret);
    assert.equal(verifyWebhookSignature(body, signature, secret), true);
    assert.equal(verifyWebhookSignature(body, `sha256=${signature}`, secret), true);
  });

  it('fails closed for missing or invalid signatures', () => {
    assert.equal(verifyWebhookSignature(body, '', secret), false);
    assert.equal(verifyWebhookSignature(body, 'deadbeef', secret), false);
    assert.equal(verifyWebhookSignature(body, signWebhookPayload(body, secret), ''), false);
  });

  it('rejects odd-length hex signatures so a trailing nibble cannot be ignored', () => {
    const signature = signWebhookPayload(body, secret);
    assert.equal(verifyWebhookSignature(body, `${signature}a`, secret), false);
    assert.equal(verifyWebhookSignature(body, 'abc', secret), false);
  });

  it('allows manual confirm only for admin or sandbox mode', () => {
    assert.equal(canManuallyConfirmPayment({ role: 'client', paymentSandbox: false }), false);
    assert.equal(canManuallyConfirmPayment({ role: 'client', paymentSandbox: true }), true);
    assert.equal(canManuallyConfirmPayment({ role: 'admin', paymentSandbox: false }), true);
  });

  it('rejects webhook timestamps outside the replay window', () => {
    const now = Date.now();
    assert.equal(verifyWebhookTimestamp('', 300, now), true);
    assert.equal(verifyWebhookTimestamp(String(Math.floor(now / 1000)), 300, now), true);
    assert.equal(verifyWebhookTimestamp(String(Math.floor(now / 1000) - 1000), 300, now), false);
  });
});

describe('Cameroon phone and payment state helpers', () => {
  it('validates Cameroon mobile numbers and detects the operator', () => {
    assert.equal(isValidCameroonMobile('+237 670 123 456'), true);
    assert.equal(isValidCameroonMobile('690123456'), true);
    assert.equal(isValidCameroonMobile('+237 220 123 456'), false);
    assert.equal(detectCameroonOperator('670123456'), 'mtn_momo');
    assert.equal(detectCameroonOperator('+237691112233'), 'orange_money');
  });

  it('never downgrades a completed payment', () => {
    assert.deepEqual(nextPaymentStatus('completed', 'FAILED'), {
      status: 'completed',
      changed: false,
      paid: true
    });
    assert.equal(nextPaymentStatus('pending', 'SUCCESSFUL').status, 'completed');
    assert.equal(nextPaymentStatus('pending', 'EXPIRED').status, 'expired');
  });
});

describe('startup and seed guards', () => {
  it('refuses the development JWT fallback in production', () => {
    assert.throws(() => resolveJwtSecret('production', ''), /JWT_SECRET/);
    assert.equal(resolveJwtSecret('development', ''), 'dev_secret_change_me');
    assert.equal(resolveJwtSecret('production', 'real-secret'), 'real-secret');
  });

  it('redacts credentials from MongoDB URIs before logging', () => {
    assert.equal(
      redactMongoUri('mongodb://smooth:secret@127.0.0.1:27017/smooth'),
      'mongodb://smooth:***@127.0.0.1:27017/smooth'
    );
    assert.equal(
      redactMongoUri('mongodb+srv://atlasUser:p%40ss@cluster.example.net/smooth'),
      'mongodb+srv://atlasUser:***@cluster.example.net/smooth'
    );
    assert.equal(redactMongoUri('mongodb://127.0.0.1:27017/smooth'), 'mongodb://127.0.0.1:27017/smooth');
  });

  it('does not invent production CORS origins', () => {
    assert.deepEqual(parseCorsOrigins('', 'production'), []);
    assert.deepEqual(parseCorsOrigins('https://smooth.cm, https://www.smooth.cm', 'production'), [
      'https://smooth.cm',
      'https://www.smooth.cm'
    ]);
  });

  it('blocks seed wipes in production unless overridden', () => {
    assert.throws(
      () => assertSeedAllowed({ nodeEnv: 'production', allowFlag: 'false', argv: [] }),
      /Refusing to seed/
    );
    assert.doesNotThrow(() =>
      assertSeedAllowed({ nodeEnv: 'production', allowFlag: 'true', argv: [] })
    );
    assert.doesNotThrow(() =>
      assertSeedAllowed({ nodeEnv: 'production', allowFlag: '', argv: ['--allow-production'] })
    );
    assert.doesNotThrow(() => assertSeedAllowed({ nodeEnv: 'development', argv: [] }));
  });
});

describe('upload access rules', () => {
  it('keeps PDFs and KYC/CV purposes private', () => {
    assert.equal(
      resolveUploadVisibility({ originalName: 'passport.pdf', mimeType: 'application/pdf' }).visibility,
      'private'
    );
    assert.equal(
      resolveUploadVisibility({ purpose: 'cv', originalName: 'cv.jpg', mimeType: 'image/jpeg' }).visibility,
      'private'
    );
    assert.equal(
      resolveUploadVisibility({ purpose: 'listing', originalName: 'home.jpg', mimeType: 'image/jpeg' }).visibility,
      'public'
    );
  });

  it('defaults images to private unless an explicit public purpose is passed', () => {
    assert.equal(
      resolveUploadVisibility({ originalName: 'id-card.jpg', mimeType: 'image/jpeg' }).visibility,
      'private'
    );
    assert.equal(
      resolveUploadVisibility({
        visibility: 'public',
        originalName: 'maybe-kyc.png',
        mimeType: 'image/png'
      }).visibility,
      'private'
    );
    assert.equal(
      resolveUploadVisibility({ purpose: 'avatar', originalName: 'me.webp', mimeType: 'image/webp' }).visibility,
      'public'
    );
    assert.equal(
      resolveUploadVisibility({ purpose: 'public', originalName: 'hero.jpg', mimeType: 'image/jpeg' }).visibility,
      'public'
    );
  });

  it('authorizes private documents only for the owner or an admin', async () => {
    const doc = { visibility: 'private', ownerId: { toString: () => 'owner-1' }, purpose: 'kyc' };
    assert.equal(await canAccessUpload(doc, null), false);
    assert.equal(await canAccessUpload(doc, { id: 'other', role: 'client' }), false);
    assert.equal(await canAccessUpload(doc, { id: 'owner-1', role: 'owner' }), true);
    assert.equal(await canAccessUpload(doc, { id: 'admin-1', role: 'admin' }), true);
    assert.equal(await canAccessUpload({ visibility: 'public', ownerId: { toString: () => 'owner-1' } }, null), true);
  });
});
