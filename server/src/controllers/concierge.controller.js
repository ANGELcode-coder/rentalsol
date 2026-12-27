import mongoose from 'mongoose';
import { ConciergeRequest, Payment, ServiceProvider } from '../models/index.js';
import { errors } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';
import { ok, created } from '../utils/response.js';
import { generateRef } from '../utils/generateRef.js';
import { CONCIERGE_TYPES, REQUEST_STATUSES } from '../config/constants.js';
import { assertPositiveXaf, publicConciergeCatalog, quoteConciergeOnCreate } from '../config/pricing.js';
import { notifyUser } from '../utils/notify.js';

const ADMIN_STATUSES = [...REQUEST_STATUSES];
const TERMINAL_QUOTE_STATUSES = ['cancelled', 'rejected', 'completed'];

export const getConciergeCatalog = asyncHandler(async (_req, res) => {
  return ok(res, { catalog: publicConciergeCatalog() });
});

// POST /concierge — client creates request
export const createConcierge = asyncHandler(async (req, res) => {
  const { type, details, location, city, date, time } = req.body;
  if (!type) throw errors.validation('type is required');
  if (!CONCIERGE_TYPES.includes(type)) {
    throw errors.validation('Invalid concierge type', { type });
  }
  if (!details) throw errors.validation('details are required');

  const priced = quoteConciergeOnCreate(type);

  const request = await ConciergeRequest.create({
    ref: generateRef('CON'),
    userId: req.user.id,
    type,
    details,
    location: location || '',
    city: city || '',
    date: date ? new Date(date) : null,
    time: time || '',
    cost: priced.cost,
    quoteStatus: priced.quoteStatus,
    quoteNotes: '',
    quotedAt: priced.quoteStatus === 'quoted' ? new Date() : null,
    status: 'submitted'
  });

  await notifyUser(req.user.id, {
    type: 'concierge',
    title: 'Concierge request submitted',
    message: `Your request ${request.ref} was submitted.`,
    link: `/concierge/${request.ref}`
  });

  return created(res, { request });
});

// GET /concierge/mine — client's requests
export const myConcierge = asyncHandler(async (req, res) => {
  const { status, type, page = 1, limit = 20 } = req.query;
  const filter = { userId: req.user.id };
  if (status) filter.status = status;
  if (type) filter.type = type;

  const total = await ConciergeRequest.countDocuments(filter);
  const requests = await ConciergeRequest.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { requests },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

// GET /concierge/providers/mine — provider-assigned concierge tasks
export const providerConcierge = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const provider = await ServiceProvider.findOne({ userId: req.user.id });
  if (!provider) throw errors.notFound('Provider profile not found');

  const filter = { assigneeId: provider._id };
  if (status) filter.status = status;

  const total = await ConciergeRequest.countDocuments(filter);
  const requests = await ConciergeRequest.find(filter)
    .sort({ createdAt: 1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { requests },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

// GET /concierge/:ref — request detail (owner or admin)
export const getConcierge = asyncHandler(async (req, res) => {
  const request = await ConciergeRequest.findOne({ ref: req.params.ref });
  if (!request) throw errors.notFound('Request not found');

  const isOwner = request.userId.toString() === req.user.id;
  let isAssignee = false;
  if (request.assigneeId && req.user.role === 'provider') {
    const prov = await ServiceProvider.findById(request.assigneeId);
    isAssignee = prov && prov.userId.toString() === req.user.id;
  }

  if (!isOwner && !isAssignee && req.user.role !== 'admin') {
    throw errors.forbidden('You do not have access to this request');
  }
  return ok(res, { request });
});

async function findConciergeByIdOrRef(idOrRef) {
  if (mongoose.isValidObjectId(idOrRef)) {
    const byId = await ConciergeRequest.findById(idOrRef);
    if (byId) return byId;
  }
  return ConciergeRequest.findOne({ ref: idOrRef });
}

// PATCH /admin/concierge/:id/quote — admin sets the official XAF cost
export const quoteConcierge = asyncHandler(async (req, res) => {
  const cost = assertPositiveXaf(req.body.cost, 'cost');
  const quoteNotes = req.body.quoteNotes === undefined ? undefined : String(req.body.quoteNotes || '').trim();

  const request = await findConciergeByIdOrRef(req.params.id);
  if (!request) throw errors.notFound('Request not found');
  const stored = await ConciergeRequest.collection.findOne(
    { _id: request._id },
    { projection: { status: 1 } }
  );
  if (TERMINAL_QUOTE_STATUSES.includes(stored?.status || request.status)) {
    throw errors.conflict('Cannot quote a cancelled, rejected, or completed request');
  }
  if (request.paymentStatus === 'paid') {
    throw errors.conflict('Cannot change the quote after payment');
  }

  const pendingPayment = await Payment.findOne({
    conciergeRef: request.ref,
    status: 'pending'
  }).select('_id ref status');
  if (pendingPayment) {
    throw errors.conflict('Cannot change the quote while a payment is pending');
  }

  request.cost = cost;
  request.quoteStatus = 'quoted';
  request.quotedAt = new Date();
  request.quotedBy = req.user.id;
  if (quoteNotes !== undefined) request.quoteNotes = quoteNotes;
  await request.save();

  await notifyUser(request.userId, {
    type: 'concierge',
    title: 'Concierge quote ready',
    message: `Request ${request.ref} was quoted at ${cost} XAF.`,
    link: `/concierge/${request.ref}`
  });

  return ok(res, { request });
});

// PUT /concierge/:ref/status — admin assigns/transitions, provider transitions
export const updateConciergeStatus = asyncHandler(async (req, res) => {
  const { status, assigneeId } = req.body;
  if (!status || !REQUEST_STATUSES.includes(status)) {
    throw errors.validation('Invalid status', { status: 'invalid' });
  }

  const request = await ConciergeRequest.findOne({ ref: req.params.ref });
  if (!request) throw errors.notFound('Request not found');

  if (req.user.role === 'admin') {
    if (!ADMIN_STATUSES.includes(status)) throw errors.forbidden('Invalid admin transition');
    if (assigneeId) {
      const provider = await ServiceProvider.findById(assigneeId);
      if (!provider) throw errors.notFound('Assignee provider not found');
      request.assigneeId = provider._id;
    }
  } else if (req.user.role === 'provider') {
    const prov = await ServiceProvider.findById(request.assigneeId);
    const isAssignee = prov && prov.userId.toString() === req.user.id;
    if (!isAssignee) throw errors.forbidden('Not assigned to you');
    if (!['confirmed', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      throw errors.forbidden('Invalid provider transition');
    }
  } else {
    throw errors.forbidden('Not permitted');
  }

  request.status = status;
  if (status === 'completed') request.completedAt = new Date();
  await request.save();

  await notifyUser(request.userId, {
    type: 'concierge',
    title: 'Concierge status updated',
    message: `Request ${request.ref} is now ${status}.`,
    link: `/concierge/${request.ref}`
  });
  if (request.assigneeId) {
    const assignee = await ServiceProvider.findById(request.assigneeId).select('userId');
    if (assignee?.userId && assignee.userId.toString() !== req.user.id) {
      await notifyUser(assignee.userId, {
        type: 'concierge',
        title: 'Concierge assignment updated',
        message: `Request ${request.ref} is now ${status}.`,
        link: `/concierge/${request.ref}`
      });
    }
  }

  return ok(res, { request });
});