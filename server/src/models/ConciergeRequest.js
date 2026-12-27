import mongoose from 'mongoose';
import { CONCIERGE_TYPES, REQUEST_STATUSES } from '../config/constants.js';
import { QUOTE_STATUSES, resolveConciergeQuoteStatus } from '../config/pricing.js';

const conciergeSchema = new mongoose.Schema(
  {
    ref: { type: String, required: true, unique: true, index: true },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    type: { type: String, enum: CONCIERGE_TYPES, required: true, index: true },
    details: { type: String, trim: true, maxlength: 3000, default: '' },
    location: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    date: { type: Date, default: null },
    time: { type: String, default: '' },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceProvider',
      default: null
    },
    cost: { type: Number, min: 0, default: 0 },
    quoteStatus: { type: String, enum: QUOTE_STATUSES, default: 'pending_quote', index: true },
    quoteNotes: { type: String, trim: true, maxlength: 2000, default: '' },
    quotedAt: { type: Date, default: null },
    quotedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    status: { type: String, enum: REQUEST_STATUSES, default: 'submitted' },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'pending', 'paid', 'refunded'],
      default: 'unpaid'
    },
    paymentRef: { type: String, default: '' },
    completedAt: { type: Date, default: null }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.quoteStatus = resolveConciergeQuoteStatus(doc);
        return ret;
      }
    }
  }
);

conciergeSchema.pre('save', function persistLegacyQuoteStatus() {
  if (typeof this.$isDefault === 'function' && this.$isDefault('quoteStatus')) {
    this.quoteStatus = resolveConciergeQuoteStatus(this);
  } else if (this.quoteStatus == null || this.quoteStatus === '') {
    this.quoteStatus = resolveConciergeQuoteStatus(this);
  }
});

conciergeSchema.index({ userId: 1, createdAt: -1 });
conciergeSchema.index({ status: 1 });
conciergeSchema.index({ type: 1 });

const ConciergeRequest = mongoose.model('ConciergeRequest', conciergeSchema);
export default ConciergeRequest;
