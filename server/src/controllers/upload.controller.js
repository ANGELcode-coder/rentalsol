import path from 'node:path';
import multer from 'multer';
import fs from 'node:fs';
import { v2 as cloudinary } from 'cloudinary';
import { Upload, Job, JobApplication, User } from '../models/index.js';
import { errors } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';
import { ok } from '../utils/response.js';
import { config } from '../config/index.js';

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const PUBLIC_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'public');
const PRIVATE_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'private');
const TEMP_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'tmp');

for (const dir of [PUBLIC_UPLOADS_DIR, PRIVATE_UPLOADS_DIR, TEMP_UPLOADS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const diskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, TEMP_UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '';
    const base = path.basename(file.originalname, ext).replace(/[^a-z0-9]/gi, '_').slice(0, 60);
    cb(null, `${Date.now()}-${base}${ext}`);
  }
});

const ACCEPTED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf', '.heic'
]);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic']);
const PRIVATE_PURPOSES = new Set(['kyc', 'cv', 'certificate', 'document']);
const PUBLIC_PURPOSES = new Set(['listing', 'avatar', 'public']);

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ACCEPTED_EXTENSIONS.has(ext)) {
    return cb(errors.validation(`Unsupported file type: ${ext}. Allowed: jpg, jpeg, png, webp, gif, pdf, heic`));
  }
  return cb(null, true);
};

const upload = multer({
  storage: diskStorage,
  limits: { fileSize: config.maxFileSizeMb * 1024 * 1024 },
  fileFilter
});

export function resolveUploadVisibility({ purpose, visibility, originalName, mimeType }) {
  const ext = path.extname(originalName || '').toLowerCase();
  const requestedPurpose = String(purpose || '').toLowerCase();
  const requestedVisibility = String(visibility || '').toLowerCase();

  if (PRIVATE_PURPOSES.has(requestedPurpose) || requestedVisibility === 'private') {
    return { visibility: 'private', purpose: PRIVATE_PURPOSES.has(requestedPurpose) ? requestedPurpose : 'document' };
  }
  if (ext === '.pdf' || mimeType === 'application/pdf') {
    return { visibility: 'private', purpose: requestedPurpose || 'document' };
  }
  // Images stay private unless the caller names an explicit public purpose.
  // This prevents accidental public exposure of KYC/CV photos uploaded without a purpose.
  if (PUBLIC_PURPOSES.has(requestedPurpose)) {
    return {
      visibility: 'public',
      purpose: requestedPurpose === 'public' ? 'other' : requestedPurpose
    };
  }
  if (IMAGE_EXTENSIONS.has(ext)) {
    return { visibility: 'private', purpose: requestedPurpose || 'document' };
  }
  return { visibility: 'private', purpose: 'document' };
}

function uploadIdString(uploadDoc) {
  if (!uploadDoc?._id) return '';
  return uploadDoc._id.toString();
}

function referencesUpload(value, uploadId) {
  if (!value || !uploadId) return false;
  const text = String(value);
  return text === uploadId || text.includes(`/uploads/${uploadId}`) || text.endsWith(uploadId);
}

async function employerCanAccessCv(uploadDoc, user) {
  if (!user || user.role !== 'employer') return false;
  if (!['cv', 'certificate'].includes(uploadDoc.purpose)) return false;

  const uploadId = uploadIdString(uploadDoc);
  const ownerId = uploadDoc.ownerId?.toString?.() || String(uploadDoc.ownerId || '');
  if (!uploadId || !ownerId) return false;

  const applications = await JobApplication.find({
    seekerId: ownerId,
    $or: [
      { cvUrl: uploadId },
      { cvUrl: `/api/v1/uploads/${uploadId}` },
      { certificates: uploadId },
      { certificates: `/api/v1/uploads/${uploadId}` }
    ]
  })
    .select('jobId cvUrl certificates seekerId')
    .lean();

  const matching = applications.filter((application) => {
    const seekerId = application.seekerId?.toString?.() || String(application.seekerId || '');
    if (seekerId !== ownerId) return false;
    return (
      referencesUpload(application.cvUrl, uploadId) ||
      (application.certificates || []).some((cert) => referencesUpload(cert, uploadId))
    );
  });
  if (!matching.length) return false;

  const jobIds = matching.map((application) => application.jobId);
  const ownedJob = await Job.exists({ _id: { $in: jobIds }, employerId: user.id });
  return Boolean(ownedJob);
}

export async function canAccessUpload(uploadDoc, user) {
  if (!uploadDoc) return false;
  if (uploadDoc.visibility === 'public') return true;
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (uploadDoc.ownerId.toString() === user.id) return true;
  return employerCanAccessCv(uploadDoc, user);
}

async function storeToCloud(file, visibility) {
  cloudinary.config({ url: config.cloudinaryUrl });
  const result = await cloudinary.uploader.upload(file.path, {
    resource_type: file.mimetype === 'application/pdf' ? 'raw' : 'image',
    type: visibility === 'private' ? 'authenticated' : 'upload'
  });
  return result;
}

function moveLocalFile(tempPath, visibility, filename) {
  const destDir = visibility === 'private' ? PRIVATE_UPLOADS_DIR : PUBLIC_UPLOADS_DIR;
  const destPath = path.join(destDir, filename);
  fs.renameSync(tempPath, destPath);
  return destPath;
}

// Middleware: accepts single `file` field
export const uploadSingle = upload.single('file');

// POST /uploads (multipart form-data, `file` field)
export const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) throw errors.validation('file field is required (multipart/form-data)');

  const { visibility, purpose } = resolveUploadVisibility({
    purpose: req.body?.purpose,
    visibility: req.body?.visibility,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype
  });

  try {
    let provider = 'local';
    let storagePath = '';
    let cloudinaryPublicId = '';
    let storedUrl = '';

    if (config.cloudinaryUrl) {
      const result = await storeToCloud(req.file, visibility);
      fs.promises.unlink(req.file.path).catch(() => {});
      provider = 'cloudinary';
      cloudinaryPublicId = result.public_id;
      storedUrl = visibility === 'public' ? result.secure_url : '';
    } else {
      storagePath = moveLocalFile(req.file.path, visibility, req.file.filename);
      storedUrl = visibility === 'public' ? `/uploads/public/${req.file.filename}` : '';
    }

    const record = await Upload.create({
      ownerId: req.user.id,
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      visibility,
      purpose,
      provider,
      storagePath,
      cloudinaryPublicId,
      url: storedUrl || 'pending'
    });

    if (visibility === 'private') {
      record.url = `/api/v1/uploads/${record._id.toString()}`;
      await record.save();
    }

    if (purpose === 'kyc') {
      await User.findByIdAndUpdate(req.user.id, {
        $push: {
          kycDocuments: {
            uploadId: record._id,
            url: record.url,
            originalName: record.originalName,
            mimeType: record.mimeType,
            uploadedAt: new Date()
          }
        },
        $set: { kycStatus: 'pending' }
      });
    }

    return ok(res, {
      id: record._id,
      url: record.url,
      provider,
      size: req.file.size,
      visibility,
      purpose
    });
  } catch (err) {
    fs.promises.unlink(req.file.path).catch(() => {});
    throw err;
  }
});

async function sendLocalFile(res, filePath, mimeType, downloadName) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw errors.notFound('File not found');
  }
  if (mimeType) res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${downloadName || path.basename(filePath)}"`);
  return res.sendFile(filePath);
}

// GET /uploads/:id — public files redirect; private files require owner or admin
export const getUpload = asyncHandler(async (req, res) => {
  const record = await Upload.findById(req.params.id);
  if (!record) throw errors.notFound('Upload not found');
  if (!(await canAccessUpload(record, req.user))) {
    throw errors.forbidden('You do not have access to this file');
  }

  if (record.provider === 'cloudinary') {
    if (record.visibility === 'public') {
      return res.redirect(record.url);
    }
    cloudinary.config({ url: config.cloudinaryUrl });
    const signed = cloudinary.url(record.cloudinaryPublicId, {
      type: 'authenticated',
      sign_url: true,
      resource_type: record.mimeType === 'application/pdf' ? 'raw' : 'image',
      secure: true
    });
    return res.redirect(signed);
  }

  return sendLocalFile(res, record.storagePath, record.mimeType, record.originalName);
});

export { PUBLIC_UPLOADS_DIR, PRIVATE_UPLOADS_DIR, UPLOADS_ROOT };
