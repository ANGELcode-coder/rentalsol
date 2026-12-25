import mongoose from 'mongoose';

const uploadSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    filename: { type: String, required: true },
    originalName: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    visibility: { type: String, enum: ['public', 'private'], required: true, default: 'private' },
    purpose: {
      type: String,
      enum: ['listing', 'avatar', 'kyc', 'cv', 'certificate', 'document', 'other'],
      default: 'other'
    },
    provider: { type: String, enum: ['local', 'cloudinary'], default: 'local' },
    storagePath: { type: String, default: '' },
    cloudinaryPublicId: { type: String, default: '' },
    url: { type: String, required: true }
  },
  { timestamps: true }
);

uploadSchema.index({ ownerId: 1, visibility: 1, createdAt: -1 });

const Upload = mongoose.model('Upload', uploadSchema);
export default Upload;
