import { PAYMENT_PAID_STATUSES } from '../../config/constants.js';

const PROVIDER_STATUS_MAP = {
  pending: 'pending',
  processing: 'processing',
  initiated: 'pending',
  successful: 'completed',
  success: 'completed',
  completed: 'completed',
  failed: 'failed',
  rejected: 'failed',
  timeout: 'expired',
  expired: 'expired',
  cancelled: 'failed',
  canceled: 'failed'
};

export function isPaidStatus(status) {
  return PAYMENT_PAID_STATUSES.includes(status);
}

export function normalizePaymentStatus(raw) {
  if (!raw) return '';
  const key = String(raw).trim().toLowerCase();
  return PROVIDER_STATUS_MAP[key] || '';
}

/**
 * Apply an incoming provider status without double-crediting or downgrading a paid payment.
 * Returns { status, changed, paid }.
 */
export function nextPaymentStatus(current, incoming) {
  const currentNorm = isPaidStatus(current) ? 'completed' : current;
  const next = normalizePaymentStatus(incoming) || incoming;

  if (isPaidStatus(current)) {
    return { status: currentNorm === 'completed' ? current : 'completed', changed: false, paid: true };
  }
  if (current === 'refunded') {
    return { status: current, changed: false, paid: false };
  }
  if (!next || next === current) {
    return { status: current, changed: false, paid: isPaidStatus(current) };
  }
  if (!['pending', 'processing'].includes(current) && ['failed', 'expired'].includes(current)) {
    return { status: current, changed: false, paid: false };
  }
  if (!['pending', 'processing', 'completed', 'failed', 'expired'].includes(next) && next !== 'success') {
    return { status: current, changed: false, paid: false };
  }

  const stored = next === 'success' ? 'completed' : next;
  return { status: stored, changed: stored !== current, paid: isPaidStatus(stored) };
}
