import crypto from 'node:crypto';
import { config } from '../../config/index.js';
import { basicAuth, requestJson } from './http.js';
import { toMsisdn } from './phone.js';

let cachedToken = { value: '', expiresAt: 0 };

export function isMtnConfigured() {
  const creds = config.mtnMomo;
  return Boolean(creds.baseUrl && creds.subscriptionKey && creds.apiUser && creds.apiKey);
}

async function getAccessToken() {
  if (cachedToken.value && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const creds = config.mtnMomo;
  const base = creds.baseUrl.replace(/\/$/, '');
  const result = await requestJson(`${base}/collection/token/`, {
    method: 'POST',
    headers: {
      Authorization: basicAuth(creds.apiUser, creds.apiKey),
      'Ocp-Apim-Subscription-Key': creds.subscriptionKey,
      'X-Target-Environment': creds.targetEnvironment
    }
  });
  if (!result.ok || !result.data?.access_token) {
    throw new Error('MTN MoMo token request failed');
  }
  const ttlSec = Number(result.data.expires_in || 3500);
  cachedToken = { value: result.data.access_token, expiresAt: Date.now() + ttlSec * 1000 };
  return cachedToken.value;
}

export async function initiateMtnPayment({ amount, phone, reference, description }) {
  const creds = config.mtnMomo;
  const base = creds.baseUrl.replace(/\/$/, '');
  const token = await getAccessToken();
  const referenceId = crypto.randomUUID();
  const headers = {
    Authorization: `Bearer ${token}`,
    'X-Reference-Id': referenceId,
    'X-Target-Environment': creds.targetEnvironment,
    'Ocp-Apim-Subscription-Key': creds.subscriptionKey,
    'Content-Type': 'application/json'
  };
  if (creds.callbackUrl) headers['X-Callback-Url'] = creds.callbackUrl;

  const result = await requestJson(`${base}/collection/v1_0/requesttopay`, {
    method: 'POST',
    headers,
    body: {
      amount: String(amount),
      currency: creds.targetEnvironment === 'sandbox' ? 'EUR' : 'XAF',
      externalId: reference,
      payer: { partyIdType: 'MSISDN', partyId: toMsisdn(phone) },
      payerMessage: description || `SMOOTH ${reference}`,
      payeeNote: reference
    }
  });

  if (![200, 202].includes(result.status)) {
    throw new Error('MTN MoMo request-to-pay failed');
  }

  return {
    simulated: false,
    status: 'pending',
    externalId: referenceId,
    providerReference: referenceId,
    paymentUrl: '',
    gatewayResponse: { httpStatus: result.status }
  };
}

export async function lookupMtnPayment(referenceId) {
  const creds = config.mtnMomo;
  const base = creds.baseUrl.replace(/\/$/, '');
  const token = await getAccessToken();
  const result = await requestJson(`${base}/collection/v1_0/requesttopay/${referenceId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Target-Environment': creds.targetEnvironment,
      'Ocp-Apim-Subscription-Key': creds.subscriptionKey
    }
  });
  if (!result.ok) throw new Error('MTN MoMo status lookup failed');
  return {
    simulated: false,
    status: result.data?.status || 'PENDING',
    transactionId: result.data?.financialTransactionId || referenceId,
    gatewayResponse: result.data
  };
}
