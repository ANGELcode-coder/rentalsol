import { config } from '../../config/index.js';
import { errors } from '../../utils/apiError.js';
import { PAYMENT_PROVIDER_ALIASES } from '../../config/constants.js';
import { isValidCameroonMobile, normalizeCameroonPhone } from './phone.js';
import { sandboxInitiate, sandboxLookup } from './sandbox.js';
import { initiateMtnPayment, isMtnConfigured, lookupMtnPayment } from './mtnMomo.js';
import { initiateOrangePayment, isOrangeConfigured, lookupOrangePayment } from './orangeMoney.js';
import { initiateCampayPayment, isCampayConfigured, lookupCampayPayment } from './campay.js';

export { detectCameroonOperator, formatCameroonPhone, isValidCameroonMobile, normalizeCameroonPhone } from './phone.js';
export { isPaidStatus, nextPaymentStatus, normalizePaymentStatus } from './status.js';

export function canonicalizeProvider(provider) {
  return PAYMENT_PROVIDER_ALIASES[provider] || '';
}

export function isProviderConfigured(provider) {
  const canonical = canonicalizeProvider(provider);
  if (canonical === 'mtn_momo') return isMtnConfigured();
  if (canonical === 'orange_money') return isOrangeConfigured();
  if (canonical === 'campay') return isCampayConfigured();
  return false;
}

function configurationError(provider) {
  return errors.unavailable(
    `Payment provider ${provider} is not configured. Set the provider credentials or enable PAYMENT_SANDBOX=true for local simulation.`
  );
}

export async function initiateProviderPayment({ provider, amount, phone, reference, description, lang }) {
  const canonical = canonicalizeProvider(provider);
  if (!canonical) throw errors.validation('provider must be mtn_momo, orange_money, or campay', { provider: 'invalid' });
  if (!isValidCameroonMobile(phone)) {
    throw errors.validation('phone must be a Cameroon mobile number (+237 6XX XXX XXX)', { phone: 'invalid' });
  }

  const normalizedPhone = normalizeCameroonPhone(phone);

  if (config.paymentSandbox) {
    return { ...sandboxInitiate({ provider: canonical, reference, phone: normalizedPhone }), provider: canonical, phone: normalizedPhone };
  }

  if (!isProviderConfigured(canonical)) {
    throw configurationError(canonical);
  }

  try {
    let result;
    if (canonical === 'mtn_momo') {
      result = await initiateMtnPayment({ amount, phone: normalizedPhone, reference, description });
    } else if (canonical === 'orange_money') {
      result = await initiateOrangePayment({ amount, phone: normalizedPhone, reference, description, lang });
    } else {
      result = await initiateCampayPayment({ amount, phone: normalizedPhone, reference, description });
    }
    return { ...result, provider: canonical, phone: normalizedPhone };
  } catch (err) {
    console.error(`[payments:${canonical}] initiation failed:`, err.message);
    throw errors.unavailable(`Unable to initiate ${canonical} payment`);
  }
}

export async function lookupProviderPayment(payment) {
  const canonical = canonicalizeProvider(payment.provider);
  if (config.paymentSandbox || String(payment.transactionId || '').startsWith('SIM-')) {
    return sandboxLookup();
  }
  if (!isProviderConfigured(canonical)) {
    throw configurationError(canonical);
  }

  try {
    if (canonical === 'mtn_momo') {
      return lookupMtnPayment(payment.providerReference || payment.transactionId);
    }
    if (canonical === 'orange_money') {
      return lookupOrangePayment({
        orderId: payment.ref,
        amount: payment.amount,
        payToken: payment.providerReference || payment.transactionId
      });
    }
    return lookupCampayPayment(payment.providerReference || payment.transactionId);
  } catch (err) {
    console.error(`[payments:${canonical}] status lookup failed:`, err.message);
    throw errors.unavailable(`Unable to look up ${canonical} payment status`);
  }
}
