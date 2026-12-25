import mongoose from 'mongoose';
import { Job, JobApplication, Upload } from '../models/index.js';
import { AppError, errors } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';
import { ok, created, message } from '../utils/response.js';
import { JOB_CATEGORIES, JOB_TYPES, APPLICATION_STATUSES } from '../config/constants.js';
import { regexContains } from '../utils/escapeRegex.js';
import { notifyUser } from '../utils/notify.js';

// GET /jobs — public, list active jobs
export const listJobs = asyncHandler(async (req, res) => {
  const { q, category, location, city, type, status = 'active', featured, page = 1, limit = 20 } = req.query;
  const filter = {};

  if (status) filter.status = status;
  if (category) filter.category = category;
  if (type) filter.type = type;
  if (city) filter.city = city;
  if (location) filter.location = regexContains(location);
  if (featured !== undefined) filter.featured = featured === 'true';
  if (q) {
    filter.$or = [
      { title: regexContains(q) },
      { description: regexContains(q) }
    ];
  }

  const total = await Job.countDocuments(filter);
  const jobs = await Job.find(filter)
    .populate('employerId', 'name avatar verified verificationBadge')
    .sort({ featured: -1, createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { jobs },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

// GET /jobs/:id — public detail
export const getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('employerId', 'name avatar verified verificationBadge');
  if (!job) throw errors.notFound('Job not found');
  return ok(res, { job });
});

// POST /jobs — employer creates
export const createJob = asyncHandler(async (req, res) => {
  const {
    title, category, location, city, type, description, requirements,
    salary, applicationDeadline, featured
  } = req.body;

  if (!title || !category || !location || !description) {
    throw errors.validation('title, category, location and description are required');
  }
  if (!JOB_CATEGORIES.includes(category)) throw errors.validation('Invalid category', { category });
  if (type && !JOB_TYPES.includes(type)) throw errors.validation('Invalid job type', { type });

  const job = await Job.create({
    employerId: req.user.id,
    title, category, location, city: city || '', type: type || 'full_time',
    description, requirements: requirements || '', salary: salary || '',
    applicationDeadline: applicationDeadline ? new Date(applicationDeadline) : null,
    featured: Boolean(featured)
  });

  return created(res, { job });
});

// PUT /jobs/:id — employer updates own
export const updateJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw errors.notFound('Job not found');
  if (job.employerId.toString() !== req.user.id && req.user.role !== 'admin') {
    throw errors.forbidden('Only the posting employer can edit this job');
  }

  const allowed = [
    'title', 'category', 'location', 'city', 'type', 'description',
    'requirements', 'salary', 'applicationDeadline', 'featured', 'status'
  ];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }

  const updated = await Job.findByIdAndUpdate(job._id, updates, { new: true, runValidators: true });
  return ok(res, { job: updated });
});

// DELETE /jobs/:id — employer deletes
export const deleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw errors.notFound('Job not found');
  if (job.employerId.toString() !== req.user.id && req.user.role !== 'admin') {
    throw errors.forbidden('Only the posting employer can delete this job');
  }
  await job.deleteOne();
  return message(res, 'Job deleted');
});

const APPLICATION_UPLOAD_PURPOSES = new Set(['cv', 'certificate']);

export function extractLocalUploadId(value) {
  if (!value) return null;
  const text = String(value).trim();
  const match = text.match(/\/uploads\/([a-fA-F0-9]{24})(?:\/|$|\?)/);
  if (match) return match[1];
  if (/^[a-fA-F0-9]{24}$/.test(text) && mongoose.isValidObjectId(text)) return text;
  return null;
}

async function assertOwnedApplicationUpload(value, userId, field) {
  const uploadId = extractLocalUploadId(value);
  if (!uploadId) return;

  const upload = await Upload.findById(uploadId);
  if (!upload) {
    throw new AppError(400, `${field} upload was not found`, 'VALIDATION');
  }
  if (upload.ownerId.toString() !== userId) {
    throw errors.forbidden(`You can only attach your own ${field} upload`);
  }
  if (!APPLICATION_UPLOAD_PURPOSES.has(upload.purpose)) {
    throw errors.forbidden(`${field} upload must use purpose cv or certificate`);
  }
}

// POST /jobs/:id/apply — seeker applies
export const applyToJob = asyncHandler(async (req, res) => {
  const { cvUrl, certificates, coverLetter } = req.body;
  if (!cvUrl) throw errors.validation('cvUrl is required');

  const job = await Job.findOne({ _id: req.params.id, status: 'active' });
  if (!job) throw errors.notFound('Job not found or closed');

  const existing = await JobApplication.findOne({ jobId: job._id, seekerId: req.user.id });
  if (existing) throw errors.conflict('You have already applied to this job');

  await assertOwnedApplicationUpload(cvUrl, req.user.id, 'cv');
  const certificateList = Array.isArray(certificates) ? certificates : certificates ? [certificates] : [];
  for (const certificate of certificateList) {
    await assertOwnedApplicationUpload(certificate, req.user.id, 'certificate');
  }

  const application = await JobApplication.create({
    jobId: job._id,
    seekerId: req.user.id,
    cvUrl,
    certificates: certificates || [],
    coverLetter: coverLetter || ''
  });

  // Bump the counter on the job
  await Job.updateOne({ _id: job._id }, { $inc: { applicationCount: 1 } });

  await notifyUser(job.employerId, {
    type: 'job_application',
    title: 'New job application',
    message: `A candidate applied to "${job.title}".`,
    link: `/jobs/${job._id}/applications`
  });

  return created(res, { application });
});

// GET /jobs/mine — employer tracks own postings
export const myJobs = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 50 } = req.query;
  const filter = { employerId: req.user.id };
  if (status) filter.status = status;

  const total = await Job.countDocuments(filter);
  const jobs = await Job.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { jobs },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

// GET /jobs/mine/applications — seeker tracks own applications
export const myApplications = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const filter = { seekerId: req.user.id };

  const total = await JobApplication.countDocuments(filter);
  const applications = await JobApplication.find(filter)
    .populate('jobId', 'title category location city salary status')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { applications },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

// GET /jobs/:id/applications — employer reviews candidates
export const jobApplications = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw errors.notFound('Job not found');
  if (job.employerId.toString() !== req.user.id && req.user.role !== 'admin') {
    throw errors.forbidden('Only the posting employer can view applications');
  }

  const applications = await JobApplication.find({ jobId: job._id })
    .populate('seekerId', 'name email phone avatar')
    .sort({ createdAt: -1 });

  return ok(res, { applications });
});

// PUT /jobs/:id/applications/:appId/status — employer updates application status
export const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!APPLICATION_STATUSES.includes(status)) {
    throw errors.validation('Invalid application status', { status: 'invalid' });
  }

  const job = await Job.findById(req.params.id);
  if (!job) throw errors.notFound('Job not found');
  if (job.employerId.toString() !== req.user.id && req.user.role !== 'admin') {
    throw errors.forbidden('Only the posting employer can update applications');
  }

  const application = await JobApplication.findOneAndUpdate(
    { _id: req.params.appId, jobId: job._id },
    { status },
    { new: true }
  );
  if (!application) throw errors.notFound('Application not found');

  await notifyUser(application.seekerId, {
    type: 'job_application',
    title: 'Application status updated',
    message: `Your application for "${job.title}" is now ${status}.`,
    link: `/jobs/mine/applications`
  });

  return ok(res, { application });
});