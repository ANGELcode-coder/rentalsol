import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../../src/app.js';
import { Listing, Review, Payment, Notification, Job, JobApplication, User, ServiceBooking, ConciergeRequest } from '../../src/models/index.js';
import { signWebhookPayload } from '../../src/utils/paymentSecurity.js';
import {
  startMemoryMongo,
  stopMemoryMongo,
  clearDb,
  createUser
} from '../helpers.js';

describe('API integration', () => {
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

  it('rejects suspended accounts at login and allows pending login for onboarding', async () => {
    await createUser({ email: 'suspended@smooth.cm', status: 'suspended', role: 'client' });
    const suspended = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'suspended@smooth.cm', password: 'Password123!' });
    assert.equal(suspended.status, 403);

    const pendingOwner = await createUser({
      email: 'pending-owner@smooth.cm',
      role: 'owner',
      status: 'pending'
    });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'pending-owner@smooth.cm', password: 'Password123!' });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.status, 'pending');

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${pendingOwner.token}`);
    assert.equal(me.status, 200);

    const createListing = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${pendingOwner.token}`)
      .send({
        title: 'Should be blocked',
        description: 'Pending owners cannot publish yet.',
        category: 'apartment',
        address: 'Akwa',
        city: 'Douala',
        price: 100000
      });
    assert.equal(createListing.status, 403);
  });

  it('does not leak password reset tokens in the API response', async () => {
    await createUser({ email: 'reset@smooth.cm' });
    const res = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'reset@smooth.cm' });
    assert.equal(res.status, 200);
    const serialized = JSON.stringify(res.body);
    assert.equal(serialized.includes('token'), false);
    assert.match(res.body.data.message, /reset link/i);
  });

  it('escapes listing search input so regex metacharacters are literal', async () => {
    const owner = await createUser({ role: 'owner', email: 'owner-search@smooth.cm' });
    await Listing.create({
      ownerId: owner.user._id,
      title: 'Bonapriso apartment',
      description: 'Quiet street',
      category: 'apartment',
      status: 'rent',
      address: 'Bonapriso',
      city: 'Douala',
      price: 200000,
      state: 'active'
    });

    const injected = await request(app).get('/api/v1/listings').query({ q: '.*' });
    assert.equal(injected.status, 200);
    assert.equal(injected.body.data.listings.length, 0);

    const real = await request(app).get('/api/v1/listings').query({ q: 'Bona' });
    assert.equal(real.body.data.listings.length, 1);
  });

  it('increments listing views and reports owner stats with req.user.id', async () => {
    const owner = await createUser({ role: 'owner', email: 'stats-owner@smooth.cm' });
    const listing = await Listing.create({
      ownerId: owner.user._id,
      title: 'Viewed house',
      description: 'Garden house',
      category: 'house',
      status: 'rent',
      address: 'Buea',
      city: 'Buea',
      price: 180000,
      state: 'active',
      viewCount: 0
    });

    const detail = await request(app).get(`/api/v1/listings/${listing._id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.listing.viewCount, 1);

    const stats = await request(app)
      .get('/api/v1/listings/stats/mine')
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(stats.status, 200);
    assert.equal(stats.body.data.stats.views, 1);
    assert.equal(stats.body.data.stats.total, 1);
  });

  it('returns review averages when targetId is a route string', async () => {
    const owner = await createUser({ role: 'owner', email: 'rev-owner@smooth.cm' });
    const client = await createUser({ role: 'client', email: 'rev-client@smooth.cm' });
    const listing = await Listing.create({
      ownerId: owner.user._id,
      title: 'Reviewed flat',
      description: 'Nice',
      category: 'flat',
      status: 'rent',
      address: 'Bastos',
      city: 'Yaoundé',
      price: 90000,
      state: 'active'
    });
    await Review.create({
      targetType: 'listing',
      targetId: listing._id,
      targetModel: 'Listing',
      userId: client.user._id,
      rating: 4,
      comment: 'Good',
      status: 'active'
    });

    const res = await request(app).get(`/api/v1/reviews/target/listing/${listing._id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.summary.averageRating, 4);
    assert.equal(res.body.data.summary.total, 1);
  });

  it('blocks self-confirm when sandbox mode is off, and accepts a signed webhook', async () => {
    const client = await createUser({ email: 'payer@smooth.cm' });
    const payment = await Payment.create({
      ref: 'PAY-TEST-001',
      userId: client.user._id,
      provider: 'mtn',
      amount: 15000,
      phone: '+237699000001',
      status: 'pending'
    });

    process.env.PAYMENT_SANDBOX = 'false';
    const blocked = await request(app)
      .post('/api/v1/payments/confirm')
      .set('Authorization', `Bearer ${client.token}`)
      .send({ paymentRef: payment.ref });
    assert.equal(blocked.status, 403);

    const unsigned = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ ref: payment.ref, status: 'success' });
    assert.equal(unsigned.status, 401);

    const payload = { ref: payment.ref, status: 'success', transactionId: 'TX-1' };
    const raw = JSON.stringify(payload);
    const signature = signWebhookPayload(raw, process.env.PAYMENT_WEBHOOK_SECRET);
    const signed = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', signature)
      .send(raw);
    assert.equal(signed.status, 200);

    const updated = await Payment.findOne({ ref: payment.ref });
    assert.equal(updated.status, 'completed');

    const notes = await Notification.find({ userId: client.user._id, type: 'payment' });
    assert.ok(notes.length >= 1);
  });

  it('creates an in-app notification when a booking is submitted', async () => {
    const client = await createUser({ email: 'booker@smooth.cm' });
    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        serviceType: 'cleaning',
        date: '2026-10-01',
        price: 20000,
        city: 'Douala'
      });
    assert.equal(res.status, 201);
    const notes = await Notification.find({ userId: client.user._id, type: 'booking' });
    assert.equal(notes.length, 1);
  });

  it('does not reflect arbitrary CORS origins', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000');
    assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:3000');

    const denied = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example');
    assert.equal(denied.headers['access-control-allow-origin'], undefined);
  });

  it('serves private uploads only to the owner or an admin', async () => {
    const owner = await createUser({ email: 'kyc-owner@smooth.cm', role: 'owner' });
    const stranger = await createUser({ email: 'stranger@smooth.cm' });
    const admin = await createUser({ email: 'admin-files@smooth.cm', role: 'admin' });

    const uploaded = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('purpose', 'kyc')
      .attach('file', Buffer.from('%PDF-1.4 test'), 'passport.pdf');
    assert.equal(uploaded.status, 200);
    assert.equal(uploaded.body.data.visibility, 'private');
    assert.match(uploaded.body.data.url, /^\/api\/v1\/uploads\//);

    const publicGuess = await request(app).get('/uploads/passport.pdf');
    assert.equal(publicGuess.status, 404);

    const anon = await request(app).get(uploaded.body.data.url);
    assert.equal(anon.status, 403);

    const other = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${stranger.token}`);
    assert.equal(other.status, 403);

    const own = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(own.status, 200);

    const asAdmin = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(asAdmin.status, 200);
  });

  it('keeps image uploads private unless an explicit public purpose is passed', async () => {
    const user = await createUser({ email: 'uploader@smooth.cm', role: 'owner' });

    const unnamed = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${user.token}`)
      .attach('file', Buffer.from('fake-kyc-image'), 'national-id.jpg');
    assert.equal(unnamed.status, 200);
    assert.equal(unnamed.body.data.visibility, 'private');
    assert.match(unnamed.body.data.url, /^\/api\/v1\/uploads\//);

    const publicGuess = await request(app).get('/uploads/public/national-id.jpg');
    assert.equal(publicGuess.status, 404);

    const listingPhoto = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${user.token}`)
      .field('purpose', 'listing')
      .attach('file', Buffer.from('fake-listing-image'), 'home.jpg');
    assert.equal(listingPhoto.status, 200);
    assert.equal(listingPhoto.body.data.visibility, 'public');
    assert.match(listingPhoto.body.data.url, /^\/uploads\/public\//);
  });

  it('lets the posting employer download a private CV submitted to that job', async () => {
    const employer = await createUser({ email: 'employer-cv@smooth.cm', role: 'employer' });
    const otherEmployer = await createUser({ email: 'other-employer@smooth.cm', role: 'employer' });
    const seeker = await createUser({ email: 'seeker-cv@smooth.cm', role: 'client' });
    const stranger = await createUser({ email: 'cv-stranger@smooth.cm', role: 'client' });

    const job = await Job.create({
      employerId: employer.user._id,
      title: 'Office assistant',
      category: 'administration',
      location: 'Douala',
      description: 'Front desk support',
      status: 'active'
    });

    const uploaded = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${seeker.token}`)
      .field('purpose', 'cv')
      .attach('file', Buffer.from('%PDF-1.4 cv'), 'cv.pdf');
    assert.equal(uploaded.status, 200);
    assert.equal(uploaded.body.data.visibility, 'private');

    const applied = await request(app)
      .post(`/api/v1/jobs/${job._id}/apply`)
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({ cvUrl: uploaded.body.data.url, coverLetter: 'Available immediately' });
    assert.equal(applied.status, 201);

    const asEmployer = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${employer.token}`);
    assert.equal(asEmployer.status, 200);

    const asOtherEmployer = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${otherEmployer.token}`);
    assert.equal(asOtherEmployer.status, 403);

    const asStranger = await request(app)
      .get(uploaded.body.data.url)
      .set('Authorization', `Bearer ${stranger.token}`);
    assert.equal(asStranger.status, 403);
  });

  it('rejects job applications that reference another user upload', async () => {
    const employer = await createUser({ email: 'employer-idor-apply@smooth.cm', role: 'employer' });
    const victim = await createUser({ email: 'victim-cv@smooth.cm', role: 'client' });
    const attacker = await createUser({ email: 'attacker-cv@smooth.cm', role: 'employer' });

    const job = await Job.create({
      employerId: employer.user._id,
      title: 'Warehouse clerk',
      category: 'administration',
      location: 'Douala',
      description: 'Stock records',
      status: 'active'
    });

    const victimCv = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${victim.token}`)
      .field('purpose', 'cv')
      .attach('file', Buffer.from('%PDF-1.4 victim-cv'), 'victim-cv.pdf');
    assert.equal(victimCv.status, 200);

    const stolenApply = await request(app)
      .post(`/api/v1/jobs/${job._id}/apply`)
      .set('Authorization', `Bearer ${attacker.token}`)
      .send({ cvUrl: victimCv.body.data.url, coverLetter: 'Please review' });
    assert.ok([400, 403].includes(stolenApply.status));

    const stored = await JobApplication.findOne({ jobId: job._id, seekerId: attacker.user._id });
    assert.equal(stored, null);
  });

  it('denies employer download when a spoofed application points at another user private file', async () => {
    const employer = await createUser({ email: 'employer-idor-get@smooth.cm', role: 'employer' });
    const victim = await createUser({ email: 'victim-private@smooth.cm', role: 'client' });

    const job = await Job.create({
      employerId: employer.user._id,
      title: 'Front desk',
      category: 'customer_service',
      location: 'Yaounde',
      description: 'Reception',
      status: 'active'
    });

    const victimCv = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${victim.token}`)
      .field('purpose', 'cv')
      .attach('file', Buffer.from('%PDF-1.4 victim-cv'), 'victim-cv.pdf');
    assert.equal(victimCv.status, 200);

    const unlabeled = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${victim.token}`)
      .attach('file', Buffer.from('fake-kyc-image'), 'national-id.jpg');
    assert.equal(unlabeled.status, 200);
    assert.equal(unlabeled.body.data.visibility, 'private');
    assert.equal(unlabeled.body.data.purpose, 'document');

    await JobApplication.create({
      jobId: job._id,
      seekerId: employer.user._id,
      cvUrl: victimCv.body.data.url,
      certificates: [unlabeled.body.data.url],
      coverLetter: 'spoofed'
    });

    const cvDownload = await request(app)
      .get(victimCv.body.data.url)
      .set('Authorization', `Bearer ${employer.token}`);
    assert.equal(cvDownload.status, 403);

    const imageDownload = await request(app)
      .get(unlabeled.body.data.url)
      .set('Authorization', `Bearer ${employer.token}`);
    assert.equal(imageDownload.status, 403);
  });

  it('binds initiatePayment to the linked booking or concierge amount', async () => {
    const client = await createUser({ email: 'amount-bind@smooth.cm' });
    const bookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        serviceType: 'cleaning',
        date: '2026-10-01',
        price: 20000,
        city: 'Douala'
      });
    assert.equal(bookingRes.status, 201);
    const bookingRef = bookingRes.body.data.booking.ref;

    const mismatch = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        provider: 'mtn_momo',
        amount: 500,
        phone: '+237 670 123 456',
        bookingRef
      });
    assert.equal(mismatch.status, 400);

    const matched = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        provider: 'mtn_momo',
        amount: 20000,
        phone: '+237 670 123 456',
        bookingRef
      });
    assert.equal(matched.status, 201);
    assert.equal(matched.body.data.payment.amount, 20000);

    const omitted = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        provider: 'mtn_momo',
        phone: '+237 670 123 456',
        bookingRef
      });
    assert.equal(omitted.status, 201);
    assert.equal(omitted.body.data.payment.amount, 20000);

    const conciergeRes = await request(app)
      .post('/api/v1/concierge')
      .set('Authorization', `Bearer ${client.token}`)
      .send({ type: 'airport', details: 'Pickup at DLA', cost: 15000 });
    assert.equal(conciergeRes.status, 201);
    const conciergeRef = conciergeRes.body.data.request.ref;

    const conciergeMismatch = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        provider: 'orange_money',
        amount: 1,
        phone: '+237 690 123 456',
        conciergeRef
      });
    assert.equal(conciergeMismatch.status, 400);

    const conciergeOk = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${client.token}`)
      .send({
        provider: 'orange_money',
        phone: '+237 690 123 456',
        conciergeRef
      });
    assert.equal(conciergeOk.status, 201);
    assert.equal(conciergeOk.body.data.payment.amount, 15000);

    const storedBooking = await ServiceBooking.findOne({ ref: bookingRef });
    const storedConcierge = await ConciergeRequest.findOne({ ref: conciergeRef });
    assert.equal(storedBooking.price, 20000);
    assert.equal(storedConcierge.cost, 15000);
  });

  it('accepts an Orange Money webhook with a valid notif_token and rejects a bad token', async () => {
    const client = await createUser({ email: 'orange-notif@smooth.cm' });
    const payment = await Payment.create({
      ref: 'PAY-ORANGE-NOTIF',
      userId: client.user._id,
      provider: 'orange_money',
      amount: 8000,
      phone: '237690000099',
      status: 'pending',
      providerMeta: { notifToken: 'orange-notif-token-valid' }
    });

    const missing = await request(app)
      .post('/api/v1/payments/webhook/orange_money')
      .send({ ref: payment.ref, status: 'SUCCESS' });
    assert.equal(missing.status, 401);

    const invalid = await request(app)
      .post('/api/v1/payments/webhook/orange_money')
      .send({ ref: payment.ref, status: 'SUCCESS', notif_token: 'wrong-token' });
    assert.equal(invalid.status, 401);

    const stillPending = await Payment.findOne({ ref: payment.ref });
    assert.equal(stillPending.status, 'pending');

    const accepted = await request(app)
      .post('/api/v1/payments/webhook/orange_money')
      .send({
        ref: payment.ref,
        status: 'SUCCESS',
        txnid: 'OM-TX-1',
        notif_token: 'orange-notif-token-valid'
      });
    assert.equal(accepted.status, 200);

    const updated = await Payment.findOne({ ref: payment.ref });
    assert.equal(updated.status, 'completed');

    const fetched = await request(app)
      .get(`/api/v1/payments/${payment.ref}`)
      .set('Authorization', `Bearer ${client.token}`);
    assert.equal(fetched.status, 200);
    const serialized = JSON.stringify(fetched.body);
    assert.equal(serialized.includes('orange-notif-token-valid'), false);
    assert.equal(fetched.body.data.payment.providerMeta, undefined);
  });

  it('rejects an odd-length hex webhook signature with 401', async () => {
    const client = await createUser({ email: 'odd-hex@smooth.cm' });
    const payment = await Payment.create({
      ref: 'PAY-ODD-HEX',
      userId: client.user._id,
      provider: 'mtn_momo',
      amount: 9000,
      phone: '237670000099',
      status: 'pending'
    });

    const payload = { ref: payment.ref, status: 'SUCCESSFUL' };
    const raw = JSON.stringify(payload);
    const signature = signWebhookPayload(raw, process.env.PAYMENT_WEBHOOK_SECRET);
    const odd = await request(app)
      .post('/api/v1/payments/webhook/mtn_momo')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', `${signature}a`)
      .send(raw);
    assert.equal(odd.status, 401);

    const stored = await Payment.findOne({ ref: payment.ref });
    assert.equal(stored.status, 'pending');
  });

  it('activates a pending account when admin KYC approval succeeds', async () => {
    const owner = await createUser({
      email: 'kyc-activate@smooth.cm',
      role: 'owner',
      status: 'pending',
      verified: false
    });
    const admin = await createUser({ email: 'kyc-activate-admin@smooth.cm', role: 'admin' });

    const uploaded = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('purpose', 'kyc')
      .attach('file', Buffer.from('%PDF-1.4 kyc-activate'), 'national-id.pdf');
    assert.equal(uploaded.status, 200);

    const approved = await request(app)
      .patch(`/api/v1/admin/kyc/${owner.user._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'approved', note: 'Documents match' });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.submission.kycStatus, 'approved');
    assert.equal(approved.body.data.submission.status, 'active');

    const stored = await User.findById(owner.user._id);
    assert.equal(stored.status, 'active');
    assert.equal(stored.verified, true);
    assert.equal(stored.kycStatus, 'approved');
  });

  it('answers Support AI chat in English and French with Angel contact handoff', async () => {
    delete process.env.SUPPORT_AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.XAI_API_KEY;

    const english = await request(app)
      .post('/api/v1/support/chat')
      .send({ message: 'How do MTN and Orange Money payments work?', language: 'en' });
    assert.equal(english.status, 200);
    assert.equal(english.body.success, true);
    assert.match(english.body.data.reply, /MTN/i);
    assert.match(english.body.data.reply, /Orange/i);
    assert.match(english.body.data.reply, /\+237 681 286 500/);
    assert.match(english.body.data.reply, /ngohangelzee@gmail.com/);
    assert.equal(english.body.data.contact.whatsapp, 'https://wa.me/237681286500');
    assert.equal(english.body.data.source, 'knowledge_base');
    assert.equal(JSON.stringify(english.body).includes('sk-'), false);

    const french = await request(app)
      .post('/api/v1/support/chat')
      .send({ message: 'Comment fonctionne la vérification KYC ?', language: 'fr' });
    assert.equal(french.status, 200);
    assert.match(french.body.data.reply, /KYC/);
    assert.match(french.body.data.reply, /WhatsApp/);
    assert.match(french.body.data.reply, /ngohangelzee@gmail.com/);
    assert.equal(french.body.data.language, 'fr');
  });

  it('rejects empty or overly long Support AI messages with 400', async () => {
    const empty = await request(app).post('/api/v1/support/chat').send({ message: '   ' });
    assert.equal(empty.status, 400);

    const missing = await request(app).post('/api/v1/support/chat').send({});
    assert.equal(missing.status, 400);

    const tooLong = await request(app)
      .post('/api/v1/support/chat')
      .send({ message: 'a'.repeat(1001) });
    assert.equal(tooLong.status, 400);
  });

  it('exposes GET /concierge/:ref in the live router', async () => {
    const client = await createUser({ email: 'concierge@smooth.cm' });
    const created = await request(app)
      .post('/api/v1/concierge')
      .set('Authorization', `Bearer ${client.token}`)
      .send({ type: 'airport', details: 'Pickup at DLA' });
    assert.equal(created.status, 201);

    const detail = await request(app)
      .get(`/api/v1/concierge/${created.body.data.request.ref}`)
      .set('Authorization', `Bearer ${client.token}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.request.ref, created.body.data.request.ref);
  });
});

