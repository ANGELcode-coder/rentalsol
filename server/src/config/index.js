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
    // Non-production defaults to sandbox so local confirm remains usable.
    // Production stays locked unless PAYMENT_SANDBOX is explicitly enabled.
    return envFlag('PAYMENT_SANDBOX', this.env !== 'production');
  },
  get frontendUrl() {
    return process.env.FRONTEND_URL || 'http://localhost:3000';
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
  // Payment gateways (placeholders until BE-11 integration)
  get mtnApi() {
    return { base: process.env.MTN_API_BASE || '', key: process.env.MTN_API_KEY || '' };
  },
  get orangeApi() {
    return { base: process.env.ORANGE_API_BASE || '', key: process.env.ORANGE_API_KEY || '' };
  }
};
