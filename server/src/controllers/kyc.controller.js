import { User } from '../models/index.js';
import { errors } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';
import { ok } from '../utils/response.js';
import { KYC_STATUSES } from '../config/constants.js';
import { notifyUser } from '../utils/notify.js';

function serializeKycUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    kycStatus: user.kycStatus || 'none',
    kycReviewNote: user.kycReviewNote || '',
    kycReviewedAt: user.kycReviewedAt,
    kycDocuments: (user.kycDocuments || []).map((doc) => ({
      id: doc._id,
      uploadId: doc.uploadId,
      url: doc.url,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      uploadedAt: doc.uploadedAt
    }))
  };
}

export const listKyc = asyncHandler(async (req, res) => {
  const { status = 'pending', page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status && status !== 'all') {
    if (!KYC_STATUSES.includes(status)) {
      throw errors.validation('invalid kyc status', { status: 'invalid' });
    }
    filter.kycStatus = status;
  } else {
    filter.kycStatus = { $in: ['pending', 'approved', 'rejected'] };
  }

  const total = await User.countDocuments(filter);
  const users = await User.find(filter)
    .sort({ updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return ok(
    res,
    { submissions: users.map(serializeKycUser) },
    { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) }
  );
});

export const reviewKyc = asyncHandler(async (req, res) => {
  const { status, note, activateAccount } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    throw errors.validation('status must be approved or rejected', { status: 'invalid' });
  }

  const user = await User.findById(req.params.userId);
  if (!user) throw errors.notFound('User not found');
  if (!user.kycDocuments?.length && user.kycStatus === 'none') {
    throw errors.validation('user has no KYC documents to review');
  }

  user.kycStatus = status;
  user.kycReviewNote = note || '';
  user.kycReviewedAt = new Date();
  user.kycReviewedBy = req.user.id;
  if (status === 'approved') {
    user.verified = true;
    const shouldActivate =
      activateAccount === undefined ? user.status === 'pending' : Boolean(activateAccount);
    if (shouldActivate && user.status === 'pending') {
      user.status = 'active';
    }
  }
  await user.save();

  await notifyUser(user._id, {
    type: 'kyc',
    title: status === 'approved' ? 'KYC approved' : 'KYC rejected',
    message:
      status === 'approved'
        ? 'Your identity documents were approved.'
        : `Your identity documents were rejected.${note ? ` ${note}` : ''}`,
    link: '/dashboard'
  });

  return ok(res, { submission: serializeKycUser(user) });
});
