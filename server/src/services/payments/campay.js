import { config } from '../../config/index.js';
import { requestJson } from './http.js';
import { toMsisdn } from './phone.js';

let cachedToken = { value: '', expiresAt: 0 };

export function isCampayConfigured() {
  const creds = config.campay;
  return Boolean(creds.token || (creds.username && creds.password));
}

async function getAccessToken() {
  const creds = config.campay;
  if (creds.token) return creds.token;
  if (cachedToken.value && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const result = await requestJson(`${creds.baseUrl.replace(/\/$/, '')}/api/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { username: creds.username, password: creds.password }
  });
  if (!result.ok || !result.data?.token) {
    throw new Error('Campay token request failed');
  }
  const ttlSec = Number(result.data.expires_in || 3500);
  cachedToken = { value: result.data.token, expiresAt: Date.now() + ttlSec * 1000 };
  return cachedToken.value;
}

export async function initiateCampayPayment({ amount, phone, reference, description }) {
  const creds = config.campay;
  const token = await getAccessToken();
  const result = await requestJson(`${creds.baseUrl.replace(/\/$/, '')}/api/collect/`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${token}`,
      'Content-Type': 'application/json'
    },
    body: {
      amount: String(amount),
      currency: 'XAF',
      from: toMsisdn(phone),
      description: description || `SMOOTH ${reference}`,
      external_reference: reference
    }
  });
  if (!result.ok || !result.data?.reference) {
    throw new Error('Campay collect request failed');
  }
  return {
    simulated: false,
    status: 'pending',
    externalId: result.data.reference,
    providerReference: result.data.reference,
    paymentUrl: '',
    ussdCode: result.data.ussd_code || '',
    gatewayResponse: result.data
  };
}

export async function lookupCampayPayment(reference) {
  const creds = config.campay;
  const token = await getAccessToken();
  const result = await requestJson(
    `${creds.baseUrl.replace(/\/$/, '')}/api/transaction/${encodeURIComponent(reference)}/`,
    {
      headers: { Authorization: `Token ${token}` }
    }
  );
  if (!result.ok) throw new Error('Campay status lookup failed');
  return {
    simulated: false,
    status: result.data?.status || 'PENDING',
    transactionId: result.data?.operator_reference || result.data?.reference || reference,
    gatewayResponse: result.data
  };
}
