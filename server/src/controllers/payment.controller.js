import crypto from 'node:crypto';
import { Payment, ServiceBooking, ConciergeRequest } from '../models/index.js';
import { errors } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';
import { ok, created } from '../utils/response.js';
import { generateRef } from '../utils/generateRef.js';
import { PAYMENT_PROVIDERS } from '../config/constants.js';
import { config, providerWebhookSecret } from '../config/index.js';
import { notifyUser } from '../utils/notify.js';
import {
  canManuallyConfirmPayment,
  readSignatureHeader,
  readTimestampHeader,
  verifyNotifToken,
  verifyWebhookSignature,
  verifyWebhookTimestamp
} from '../utils/paymentSecurity.js';
import {
  canonicalizeProvider,
  initiateProviderPayment,
  isPaidStatus,
  lookupProviderPayment,
  nextPaymentStatus
} from '../services/payments/index.js';

function amountsMatch(left, right) {
  return Number(left) === Number(right);
}

function coversAmount(paid, expected) {
  return Number(paid) >= Number(expected);
}

const AWAITING_QUOTE_MESSAGE = 'This request is awaiting an admin price quote before payment';

async function resolveLinkedPaymentAmount({ bookingRef, conciergeRef, amount, user }) {
  let canonicalAmount = amount === undefined || amount === null || amount === '' ? null : Number(amount);

  if (bookingRef) {
    const booking = await ServiceBooking.findOne({ ref: bookingRef });
    if (!booking) throw errors.notFound('Linked booking not found');
    if (booking.customerId.toString() !== user.id && user.role !== 'admin') {
      throw errors.forbidden('Booking does not belong to you');
    }
    if (!(Number(booking.price) > 0)) {
      throw errors.badRequest('This booking has no authoritative server price');
    }
    if (canonicalAmount !== null && !amountsMatch(canonicalAmount, booking.price)) {
      throw errors.badRequest('amount does not match the linked booking price');
    }
    canonicalAmount = Number(booking.price);
  }

  if (conciergeRef) {
    const request = await ConciergeRequest.findOne({ ref: conciergeRef });
    if (!request) throw errors.notFound('Linked concierge request not found');
    if (request.userId.toString() !== user.id && user.role !== 'admin') {
      throw errors.forbidden('Concierge request does not belong to you');
    }
    if (!(Number(request.cost) > 0) || request.quoteStatus === 'pending_quote') {
      throw errors.badRequest(AWAITING_QUOTE_MESSAGE);
    }
    if (canonicalAmount !== null && !amountsMatch(canonicalAmount, request.cost)) {
      throw errors.badRequest('amount does not match the linked concierge cost');
    }
    canonicalAmount = Number(request.cost);
  }

  if (canonicalAmount === null || !Number.isFinite(canonicalAmount) || canonicalAmount <= 0) {
    throw errors.validation('valid amount is required');
  }

  return canonicalAmount;
}

async function assertPaymentCoversLinkedRecords(payment) {
  if (payment.bookingRef) {
    const booking = await ServiceBooking.findOne({ ref: payment.bookingRef });
    if (!booking) throw errors.notFound('Linked booking not found');
    if (!(Number(booking.price) > 0)) {
      throw errors.badRequest('This booking has no authoritative server price');
    }
    if (!coversAmount(payment.amount, booking.price)) {
      throw errors.badRequest('payment amount does not cover the linked booking price');
    }
  }
  if (payment.conciergeRef) {
    const request = await ConciergeRequest.findOne({ ref: payment.conciergeRef });
    if (!request) throw errors.notFound('Linked concierge request not found');
    if (!(Number(request.cost) > 0) || request.quoteStatus === 'pending_quote') {
      throw errors.badRequest(AWAITING_QUOTE_MESSAGE);
    }
    if (!coversAmount(payment.amount, request.cost)) {
      throw errors.badRequest('payment amount does not cover the linked concierge cost');
    }
  }
}

async function applyPaymentSideEffects(payment) {
  if (isPaidStatus(payment.status)) {
    await assertPaymentCoversLinkedRecords(payment);
    payment.receiptUrl = `/api/v1/payments/${payment.ref}/receipt`;
    if (!payment.paidAt) payment.paidAt = new Date();
    if (payment.bookingRef) {
      await ServiceBooking.updateOne(
        { ref: payment.bookingRef },
        { paymentStatus: 'paid', paymentRef: payment.ref }
      );
    }
    if (payment.conciergeRef) {
      await ConciergeRequest.updateOne(
        { ref: payment.conciergeRef },
        { paymentStatus: 'paid', paymentRef: payment.ref }
      );
    }
  }
  if (payment.status === 'refunded') payment.refundedAt = new Date();
}

async function notifyPaymentStatus(payment) {
  await notifyUser(payment.userId, {
    type: 'payment',
    title: 'Payment update',
    message: `Payment ${payment.ref} is now ${payment.status}.`,
    link: `/payments/${payment.ref}`
  });
}

function extractWebhookFields(body = {}) {
  const ref =
    body.ref ||
    body.externalId ||
    body.external_reference ||
    body.order_id ||
    body.orderId ||
    '';
  const status = body.status || body.payment_status || body.transactionStatus || '';
  const transactionId =
    body.transactionId ||
    body.financialTransactionId ||
    body.txnid ||
    body.operator_reference ||
    body.reference ||
    '';
  const notifToken = body.notif_token || body.notifToken || '';
  // Never persist the raw Orange notif_token as a webhook event id.
  const hashedNotifEvent = notifToken
    ? `orange:${crypto.createHash('sha256').update(String(notifToken)).digest('hex')}`
    : '';
  const eventId = body.eventId || body.event_id || hashedNotifEvent || '';
  return {
    ref: String(ref || ''),
    status: String(status || ''),
    transactionId: String(transactionId || ''),
    eventId: String(eventId || ''),
    notifToken: String(notifToken || '')
  };
}

async function findPaymentForWebhook({ ref, transactionId, notifToken }) {
  const selectHidden = '+providerMeta';
  if (ref) {
    const byRef = await Payment.findOne({
      $or: [{ ref }, { providerReference: ref }, { transactionId: ref }]
    }).select(selectHidden);
    if (byRef) return byRef;
  }
  if (transactionId) {
    const byTxn = await Payment.findOne({
      $or: [{ transactionId }, { providerReference: transactionId }, { ref: transactionId }]
    }).select(selectHidden);
    if (byTxn) return byTxn;
  }
  if (notifToken) {
    return Payment.findOne({ 'providerMeta.notifToken': notifToken }).select(selectHidden);
  }
  return null;
}

async function applyWebhookTransition(payment, { status, transactionId, eventId }) {
  if (eventId && payment.webhookEventIds.includes(eventId)) {
    return { payment, duplicate: true };
  }

  const transition = nextPaymentStatus(payment.status, status);
  if (!transition.changed) {
    if (eventId) {
      const marked = await Payment.findOneAndUpdate(
        { _id: payment._id, webhookEventIds: { $ne: eventId } },
        { $addToSet: { webhookEventIds: eventId } },
        { returnDocument: 'after' }
      );
      return { payment: marked || payment, duplicate: true };
    }
    return { payment, duplicate: true };
  }

  if (isPaidStatus(transition.status)) {
    await assertPaymentCoversLinkedRecords(payment);
  }

  const wasPaid = isPaidStatus(payment.status);
  const filter = { _id: payment._id, status: payment.status };
  if (eventId) filter.webhookEventIds = { $ne: eventId };

  const setFields = { status: transition.status };
  if (transactionId) setFields.transactionId = transactionId;
  if (isPaidStatus(transition.status)) {
    setFields.receiptUrl = `/api/v1/payments/${payment.ref}/receipt`;
    setFields.paidAt = payment.paidAt || new Date();
  }
  if (transition.status === 'refunded') {
    setFields.refundedAt = new Date();
  }

  const update = { $set: setFields };
  if (eventId) update.$addToSet = { webhookEventIds: eventId };

  const updated = await Payment.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  if (!updated) {
    const latest = await Payment.findById(payment._id);
    return { payment: latest || payment, duplicate: true };
  }

  await applyPaymentSideEffects(updated);
  await updated.save();
  if (!wasPaid) await notifyPaymentStatus(updated);
  return { payment: updated, duplicate: false };
}

function rejectWebhook(res, message = 'invalid webhook signature') {
  console.warn('[payments] webhook rejected:', message);
  return res.status(401).json({
    success: false,
    error: { code: 'UNAUTHORIZED', message }
  });
}

function isOrangeMoneyPayment(provider, payment) {
  const expected = canonicalizeProvider(provider);
  const actual = canonicalizeProvider(payment?.provider);
  return expected === 'orange_money' || actual === 'orange_money' || payment?.provider === 'orange';
}

async function handleSignedWebhook(req, res, provider) {
  const secret = provider ? providerWebhookSecret(provider) : config.paymentWebhookSecret;
  const signature = readSignatureHeader(req.headers);
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const hmacOk = verifyWebhookSignature(rawBody, signature, secret);

  const timestamp = readTimestampHeader(req.headers);
  if (hmacOk && !verifyWebhookTimestamp(timestamp, config.paymentWebhookMaxSkewSec)) {
    return rejectWebhook(res, 'webhook timestamp is outside the allowed window');
  }

  const fields = extractWebhookFields(req.body || {});
  const payment =
    fields.ref || fields.transactionId || fields.notifToken ? await findPaymentForWebhook(fields) : null;
  const orangeCallback = isOrangeMoneyPayment(provider, payment);
  const orangeOk =
    !hmacOk &&
    orangeCallback &&
    payment &&
    verifyNotifToken(fields.notifToken, payment.providerMeta?.notifToken);

  if (!hmacOk && !orangeOk) {
    return rejectWebhook(
      res,
      orangeCallback ? 'invalid webhook signature or notif_token' : 'invalid webhook signature'
    );
  }

  if (!fields.ref && !fields.transactionId && !fields.notifToken) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION', message: 'invalid webhook payload' } });
  }
  if (!fields.status) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION', message: 'invalid webhook payload' } });
  }

  if (!payment) {
    return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'payment not found' } });
  }

  if (provider) {
    const expected = canonicalizeProvider(provider);
    const actual = canonicalizeProvider(payment.provider);
    if (expected && actual && expected !== actual && payment.provider !== 'campay') {
      return res.status(409).json({
        success: false,
        error: { code: 'CONFLICT', message: 'webhook provider does not match payment' }
      });
    }
  }

  await applyWebhookTransition(payment, fields);
  return res.status(200).json({ success: true, data: { received: true } });
}

export const initiatePayment = asyncHandler(async (req, res) => {
  const { provider, amount, phone, bookingRef, conciergeRef, description } = req.body;

  if (!PAYMENT_PROVIDERS.includes(provider)) {
    throw errors.validation('provider must be mtn_momo, orange_money, campay, mtn, or orange', { provider: 'invalid' });
  }
  if (!phone) throw errors.validation('phone is required');

  const verifiedAmount = await resolveLinkedPaymentAmount({
    bookingRef,
    conciergeRef,
    amount,
    user: req.user
  });

  const paymentRef = generateRef('PAY');
  const gateway = await initiateProviderPayment({
    provider,
    amount: verifiedAmount,
    phone,
    reference: paymentRef,
    description: description || '',
    lang: req.headers['accept-language'] === 'fr' ? 'fr' : 'en'
  });

  const payment = await Payment.create({
    ref: paymentRef,
    userId: req.user.id,
    provider: gateway.provider,
    amount: verifiedAmount,
    bookingRef: bookingRef || '',
    conciergeRef: conciergeRef || '',
    description: description || '',
    phone: gateway.phone,
    status: 'pending',
    transactionId: gateway.externalId || '',
    providerReference: gateway.providerReference || gateway.externalId || '',
    paymentUrl: gateway.paymentUrl || '',
    providerMeta: gateway.notifToken ? { notifToken: gateway.notifToken } : {},
    gatewayResponse: {
      simulated: gateway.simulated,
      ussdCode: gateway.ussdCode || '',
      instructions: gateway.instructions || null
    }
  });

  return created(res, {
    payment,
    paymentRef: payment.ref,
    provider: payment.provider,
    status: payment.status,
    redirect: payment.paymentUrl || undefined,
    gateway: {
      simulated: Boolean(gateway.simulated),
      instructions: gateway.instructions || null,
      ussdCode: gateway.ussdCode || ''
    }
  });
});

export const confirmPayment = asyncHandler(async (req, res) => {
  if (!canManuallyConfirmPayment({ role: req.user.role, paymentSandbox: config.paymentSandbox })) {
    throw errors.forbidden('Payment confirmation requires provider verification');
  }

  const { paymentRef } = req.body;
  if (!paymentRef) throw errors.validation('paymentRef is required');

  const filter = req.user.role === 'admin' ? { ref: paymentRef } : { ref: paymentRef, userId: req.user.id };
  const payment = await Payment.findOne(filter);
  if (!payment) throw errors.notFound('Payment not found');
  if (isPaidStatus(payment.status)) throw errors.conflict('Payment already successful');
  if (payment.status === 'refunded') throw errors.conflict('Payment was refunded');

  payment.status = 'completed';
  await applyPaymentSideEffects(payment);
  await payment.save();
  await notifyPaymentStatus(payment);

  return ok(res, { payment });
});

export const paymentWebhook = asyncHandler(async (req, res) => handleSignedWebhook(req, res, null));

export const paymentWebhookForProvider = asyncHandler(async (req, res) => {
  const provider = canonicalizeProvider(req.params.provider) || req.params.provider;
  if (!['mtn_momo', 'orange_money', 'campay'].includes(provider)) {
    return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'unknown payment provider' } });
  }
  return handleSignedWebhook(req, res, provider);
});

export const getPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ ref: req.params.ref });
  if (!payment) throw errors.notFound('Payment not found');
  if (payment.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    throw errors.forbidden('Not your payment');
  }

  if (['pending', 'processing'].includes(payment.status) && !config.paymentSandbox) {
    try {
      const lookup = await lookupProviderPayment(payment);
      const transition = nextPaymentStatus(payment.status, lookup.status);
      if (transition.changed) {
        payment.status = transition.status;
        if (lookup.transactionId) payment.transactionId = lookup.transactionId;
        if (lookup.gatewayResponse) payment.gatewayResponse = lookup.gatewayResponse;
        await applyPaymentSideEffects(payment);
        await payment.save();
      }
    } catch (err) {
      console.warn('[payments] status lookup skipped:', err.message);
    }
  }

  return ok(res, { payment, receiptUrl: payment.receiptUrl || undefined });
});

export const myPayments = asyncHandler(async (req, res) => {
  const { status, provider, page = 1, limit = 20 } = req.query;
  const filter = { userId: req.user.id };
  if (status) filter.status = status;
  if (provider) filter.provider = provider;

  const total = await Payment.countDocuments(filter);
  const payments = await Payment.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { payments },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

export const paymentReceipt = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ ref: req.params.ref });
  if (!payment) throw errors.notFound('Payment not found');
  const canView = payment.userId.toString() === req.user.id || req.user.role === 'admin';
  if (!canView) throw errors.forbidden('Not your payment');

  if (!isPaidStatus(payment.status)) throw errors.conflict('Receipt only for successful payments');

  return ok(res, {
    receipt: {
      ref: payment.ref,
      provider: payment.provider,
      amount: payment.amount,
      currency: payment.currency,
      phone: payment.phone,
      bookingRef: payment.bookingRef,
      conciergeRef: payment.conciergeRef,
      transactionId: payment.transactionId,
      status: payment.status,
      paidAt: payment.paidAt || payment.updatedAt
    }
  });
});
