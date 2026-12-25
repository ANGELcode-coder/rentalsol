import { config } from '../../config/index.js';
import { basicAuth, requestJson } from './http.js';

let cachedToken = { value: '', expiresAt: 0 };

export function isOrangeConfigured() {
  const creds = config.orangeMoney;
  const hasAuth = Boolean(creds.authHeader || (creds.clientId && creds.clientSecret));
  return Boolean(creds.merchantKey && hasAuth);
}

async function getAccessToken() {
  if (cachedToken.value && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const creds = config.orangeMoney;
  const auth = creds.authHeader
    ? creds.authHeader.startsWith('Basic ')
      ? creds.authHeader
      : `Basic ${creds.authHeader}`
    : basicAuth(creds.clientId, creds.clientSecret);

  const result = await requestJson(`${creds.baseUrl.replace(/\/$/, '')}/oauth/v3/token`, {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: 'grant_type=client_credentials'
  });
  if (!result.ok || !result.data?.access_token) {
    throw new Error('Orange Money token request failed');
  }
  const ttlSec = Number(result.data.expires_in || 3500);
  cachedToken = { value: result.data.access_token, expiresAt: Date.now() + ttlSec * 1000 };
  return cachedToken.value;
}

function webpayPath() {
  const country = config.orangeMoney.country || 'cm';
  return `/orange-money-webpay/${country}/v1`;
}

export function resolveOrangeNotifUrl() {
  const creds = config.orangeMoney;
  if (creds.notifUrl) return creds.notifUrl.replace(/\/$/, '');
  const publicApi = String(config.publicApiUrl || '').replace(/\/$/, '');
  if (publicApi) return `${publicApi}/api/v1/payments/webhook/orange_money`;
  throw new Error(
    'Orange Money callback URL is not configured. Set ORANGE_MONEY_NOTIF_URL or PUBLIC_API_URL.'
  );
}

export async function initiateOrangePayment({ amount, reference, description, lang = 'fr' }) {
  const creds = config.orangeMoney;
  const token = await getAccessToken();
  const frontend = config.frontendUrl.replace(/\/$/, '');
  const notifUrl = resolveOrangeNotifUrl();
  const result = await requestJson(`${creds.baseUrl.replace(/\/$/, '')}${webpayPath()}/webpayment`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: {
      merchant_key: creds.merchantKey,
      currency: 'XAF',
      order_id: reference,
      amount: Number(amount),
      return_url: creds.returnUrl || `${frontend}/payments/${reference}`,
      cancel_url: creds.cancelUrl || `${frontend}/payments/${reference}`,
      notif_url: notifUrl,
      lang,
      reference: description || `SMOOTH ${reference}`
    }
  });

  if (!result.ok || !result.data?.pay_token) {
    throw new Error('Orange Money payment initiation failed');
  }

  return {
    simulated: false,
    status: 'pending',
    externalId: result.data.pay_token,
    providerReference: result.data.pay_token,
    paymentUrl: result.data.payment_url || '',
    notifToken: result.data.notif_token || '',
    gatewayResponse: {
      payToken: result.data.pay_token,
      paymentUrl: result.data.payment_url
    }
  };
}

export async function lookupOrangePayment({ orderId, amount, payToken }) {
  const creds = config.orangeMoney;
  const token = await getAccessToken();
  const result = await requestJson(`${creds.baseUrl.replace(/\/$/, '')}${webpayPath()}/transactionstatus`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: {
      order_id: orderId,
      amount: Number(amount),
      pay_token: payToken
    }
  });
  if (!result.ok) throw new Error('Orange Money status lookup failed');
  return {
    simulated: false,
    status: result.data?.status || 'PENDING',
    transactionId: result.data?.txnid || payToken,
    gatewayResponse: result.data
  };
}
