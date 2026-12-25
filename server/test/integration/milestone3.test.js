import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../../src/app.js';
import { Payment, User } from '../../src/models/index.js';
import { signWebhookPayload } from '../../src/utils/paymentSecurity.js';
import { startMemoryMongo, stopMemoryMongo, clearDb, createUser } from '../helpers.js';

function signedWebhook(path, payload, secret = process.env.PAYMENT_WEBHOOK_SECRET) {
  const raw = JSON.stringify(payload);
  return request(app)
    .post(path)
    .set('Content-Type', 'application/json')
    .set('X-Webhook-Signature', signWebhookPayload(raw, secret))
    .send(raw);
}

describe('Milestone 3 payments, webhooks, and KYC', () => {
  before(async () => {
    await startMemoryMongo();
  });

  after(async () => {
    await stopMemoryMongo();
  });

  beforeEach(async () => {
    await clearDb();
    process.env.PAYMENT_SANDBOX = 'true';
  });

  it('completes a payment from a valid signed provider webhook', async () => {
    const client = await createUser({ email: 'momo-payer@smooth.cm' });
    const payment = await Payment.create({
      ref: 'PAY-M3-001',
      userId: client.user._id,
      provider: 'mtn_momo',
      amount: 25000,
      phone: '237670000001',
      status: 'pending'
    });

    const res = await signedWebhook('/api/v1/payments/webhook/mtn_momo', {
      ref: payment.ref,
      status: 'SUCCESSFUL',
      transactionId: 'MTN-TX-99'
    });
    assert.equal(res.status, 200);

    const updated = await Payment.findOne({ ref: payment.ref });
    assert.equal(updated.status, 'completed');
    assert.equal(updated.transactionId, 'MTN-TX-99');
    assert.ok(updated.paidAt);
  });

  it('treats a duplicate completed webhook as idempotent', async () => {
    const client = await createUser({ email: 'dup-payer@smooth.cm' });
    const payment = await Payment.create({
      ref: 'PAY-M3-002',
      userId: client.user._id,
      provider: 'campay',
      amount: 12000,
      phone: '237690000001',
      status: 'pending'
    });

    const payload = { external_reference: payment.ref, status: 'SUCCESSFUL', reference: 'CP-1' };
    const first = await signedWebhook('/api/v1/payments/webhook/campay', payload);
    assert.equal(first.status, 200);

    const second = await signedWebhook('/api/v1/payments/webhook/campay', {
      ...payload,
      status: 'FAILED'
    });
    assert.equal(second.status, 200);

    const updated = await Payment.findOne({ ref: payment.ref });
    assert.equal(updated.status, 'completed');
    assert.equal(updated.transactionId, 'CP-1');
  });

  it('rejects missing or invalid webhook signatures with 401', async () => {
    const client = await createUser({ email: 'sig-payer@smooth.cm' });
    await Payment.create({
      ref: 'PAY-M3-003',
      userId: client.user._id,
      provider: 'orange_money',
      amount: 8000,
      phone: '237690000002',
      status: 'pending'
    });

    const missing = await request(app)
      .post('/api/v1/payments/webhook/orange_money')
      .send({ ref: 'PAY-M3-003', status: 'SUCCESS' });
    assert.equal(missing.status, 401);

    const invalid = await request(app)
      .post('/api/v1/payments/webhook/orange_money')
      .set('X-Webhook-Signature', 'deadbeef')
      .send({ ref: 'PAY-M3-003', status: 'SUCCESS' });
    assert.equal(invalid.status, 401);

    const stored = await Payment.findOne({ ref: 'PAY-M3-003' });
    assert.equal(stored.status, 'pending');
  });

  it('fails closed when sandbox is off and live credentials are missing', async () => {
    const client = await createUser({ email: 'live-payer@smooth.cm' });
    process.env.PAYMENT_SANDBOX = 'false';
    delete process.env.MTN_MOMO_SUBSCRIPTION_KEY;
    delete process.env.MTN_MOMO_API_USER;
    delete process.env.MTN_MOMO_API_KEY;
    delete process.env.MTN_API_KEY;

    const res = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({ provider: 'mtn_momo', amount: 5000, phone: '+237 670 000 010' });

    assert.equal(res.status, 503);
    assert.equal(res.body.success, false);
    assert.match(res.body.error.message, /not configured|PAYMENT_SANDBOX/i);
    assert.equal(await Payment.countDocuments(), 0);
  });

  it('initiates a sandbox payment for a Cameroon MTN number', async () => {
    const client = await createUser({ email: 'sandbox-payer@smooth.cm' });
    const res = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        provider: 'mtn',
        amount: 15000,
        phone: '+237 670 123 456',
        description: 'Cleaning'
      });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.payment.provider, 'mtn_momo');
    assert.equal(res.body.data.payment.status, 'pending');
    assert.equal(res.body.data.gateway.simulated, true);
  });

  it('links KYC uploads to the user and lets an admin approve or reject', async () => {
    const owner = await createUser({ email: 'kyc-user@smooth.cm', role: 'owner', status: 'pending' });
    const admin = await createUser({ email: 'kyc-admin@smooth.cm', role: 'admin' });
    const stranger = await createUser({ email: 'kyc-stranger@smooth.cm' });

    const uploaded = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('purpose', 'kyc')
      .attach('file', Buffer.from('%PDF-1.4 kyc'), 'national-id.pdf');
    assert.equal(uploaded.status, 200);

    const afterUpload = await User.findById(owner.user._id);
    assert.equal(afterUpload.kycStatus, 'pending');
    assert.equal(afterUpload.kycDocuments.length, 1);
    assert.equal(afterUpload.kycDocuments[0].url, uploaded.body.data.url);

    const forbidden = await request(app)
      .get('/api/v1/admin/kyc')
      .set('Authorization', `Bearer ${stranger.token}`);
    assert.equal(forbidden.status, 403);

    const queue = await request(app)
      .get('/api/v1/admin/kyc')
      .query({ status: 'pending' })
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(queue.status, 200);
    assert.equal(queue.body.data.submissions.length, 1);
    assert.equal(queue.body.data.submissions[0].email, 'kyc-user@smooth.cm');

    const preview = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(preview.status, 200);

    const approved = await request(app)
      .patch(`/api/v1/admin/kyc/${owner.user._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'approved', note: 'ID matches profile' });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.submission.kycStatus, 'approved');

    const other = await createUser({ email: 'kyc-reject@smooth.cm', role: 'agent', status: 'pending' });
    await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${other.token}`)
      .field('purpose', 'kyc')
      .attach('file', Buffer.from('%PDF-1.4 kyc2'), 'passport.pdf');

    const rejected = await request(app)
      .patch(`/api/v1/admin/kyc/${other.user._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'rejected', note: 'Blurry photo' });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.submission.kycStatus, 'rejected');
  });
});
