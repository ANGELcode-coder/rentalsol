import 'dotenv/config';

function envFlag(name, defaultValue) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
}

export function redactMongoUri(uri) {
  if (!uri) return uri;
  return String(uri).replace(/\/\/([^/@]+)@/, (_match, credentials) => {
    const user = String(credentials).split(':')[0] || 'user';
    return `//${user}:***@`;
  });
}

export function parseCorsOrigins(raw, env = process.env.NODE_ENV || 'development') {
  if (raw && String(raw).trim()) {
    return String(raw)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
  if (env === 'production') return [];
  return ['http://localhost:3000', 'http://127.0.0.1:3000'];
}

export function resolveJwtSecret(
  env = process.env.NODE_ENV || 'development',
  secret = process.env.JWT_SECRET
) {
  if (secret) return secret;
  if (env === 'production') {
    throw new Error('JWT_SECRET is required when NODE_ENV=production');
  }
  return 'dev_secret_change_me';
}

export function assertStartupConfig() {
  const env = process.env.NODE_ENV || 'development';
  resolveJwtSecret(env, process.env.JWT_SECRET);

  if (env === 'production') {
    if (!process.env.PAYMENT_WEBHOOK_SECRET) {
      throw new Error('PAYMENT_WEBHOOK_SECRET is required when NODE_ENV=production');
    }
    if (parseCorsOrigins(process.env.CORS_ORIGINS, env).length === 0) {
      throw new Error('CORS_ORIGINS is required when NODE_ENV=production');
    }
  }
}

export const config = {
  get port() {
    return Number(process.env.PORT || 5000);
  },
  get env() {
    return process.env.NODE_ENV || 'development';
  },
  get mongoUri() {
    return process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smooth';
  },
  mongoOptions: {
    serverSelectionTimeoutMS: 3000
  },
  get jwtSecret() {
    return resolveJwtSecret(this.env, process.env.JWT_SECRET);
  },
  get jwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || '7d';
  },
  get maxFileSizeMb() {
    return Number(process.env.MAX_FILE_SIZE_MB || 10);
  },
  get cloudinaryUrl() {
    return process.env.CLOUDINARY_URL || '';
  },
  get corsOrigins() {
    return parseCorsOrigins(process.env.CORS_ORIGINS, this.env);
  },
  get paymentWebhookSecret() {
    return process.env.PAYMENT_WEBHOOK_SECRET || '';
  },
  get paymentSandbox() {
    // Sandbox simulation is strictly opt-in. Missing/false fails closed.
    return envFlag('PAYMENT_SANDBOX', false);
  },
  get frontendUrl() {
    return process.env.FRONTEND_URL || 'http://localhost:3000';
  },
  get publicApiUrl() {
    return process.env.PUBLIC_API_URL || '';
  },
  smtp: {
    get host() {
      return process.env.SMTP_HOST || '';
    },
    get port() {
      return Number(process.env.SMTP_PORT || 587);
    },
    get secure() {
      return envFlag('SMTP_SECURE', false);
    },
    get user() {
      return process.env.SMTP_USER || '';
    },
    get pass() {
      return process.env.SMTP_PASS || '';
    },
    get from() {
      return process.env.SMTP_FROM || process.env.EMAIL_FROM || '';
    }
  },
  get paymentWebhookMaxSkewSec() {
    return Number(process.env.PAYMENT_WEBHOOK_MAX_SKEW_SEC || 300);
  },
  get mtnMomo() {
    return {
      baseUrl: process.env.MTN_MOMO_BASE_URL || process.env.MTN_API_BASE || '',
      subscriptionKey:
        process.env.MTN_MOMO_SUBSCRIPTION_KEY || process.env.MTN_API_KEY || '',
      apiUser: process.env.MTN_MOMO_API_USER || '',
      apiKey: process.env.MTN_MOMO_API_KEY || '',
      targetEnvironment: process.env.MTN_MOMO_TARGET_ENVIRONMENT || 'mtncameroon',
      callbackUrl: process.env.MTN_MOMO_CALLBACK_URL || '',
      webhookSecret: process.env.MTN_MOMO_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || ''
    };
  },
  get orangeMoney() {
    return {
      baseUrl: process.env.ORANGE_MONEY_BASE_URL || process.env.ORANGE_API_BASE || 'https://api.orange.com',
      clientId: process.env.ORANGE_MONEY_CLIENT_ID || '',
      clientSecret: process.env.ORANGE_MONEY_CLIENT_SECRET || '',
      merchantKey: process.env.ORANGE_MONEY_MERCHANT_KEY || process.env.ORANGE_API_KEY || '',
      authHeader: process.env.ORANGE_MONEY_AUTH_HEADER || '',
      country: process.env.ORANGE_MONEY_COUNTRY || 'cm',
      returnUrl: process.env.ORANGE_MONEY_RETURN_URL || '',
      cancelUrl: process.env.ORANGE_MONEY_CANCEL_URL || '',
      notifUrl: process.env.ORANGE_MONEY_NOTIF_URL || '',
      webhookSecret:
        process.env.ORANGE_MONEY_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || ''
    };
  },
  get campay() {
    return {
      baseUrl: process.env.CAMPAY_BASE_URL || 'https://www.campay.net',
      username: process.env.CAMPAY_USERNAME || '',
      password: process.env.CAMPAY_PASSWORD || '',
      token: process.env.CAMPAY_TOKEN || process.env.CAMPAY_PERMANENT_TOKEN || '',
      webhookSecret: process.env.CAMPAY_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || ''
    };
  },
  // Legacy aliases kept so older env files still resolve.
  get mtnApi() {
    return { base: this.mtnMomo.baseUrl, key: this.mtnMomo.subscriptionKey };
  },
  get orangeApi() {
    return { base: this.orangeMoney.baseUrl, key: this.orangeMoney.merchantKey };
  }
};

export function providerWebhookSecret(provider) {
  if (provider === 'mtn_momo' || provider === 'mtn') return config.mtnMomo.webhookSecret;
  if (provider === 'orange_money' || provider === 'orange') return config.orangeMoney.webhookSecret;
  if (provider === 'campay') return config.campay.webhookSecret;
  return config.paymentWebhookSecret;
}
