import rateLimit from 'express-rate-limit';

const limiterResponse = {
  success: false,
  error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' }
};

const skipInTest = () => process.env.NODE_ENV === 'test';

export const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limiterResponse,
  skip: (req) =>
    skipInTest() ||
    req.path === '/api/v1/payments/webhook' ||
    req.path.startsWith('/api/v1/payments/webhook/')
});

export const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limiterResponse,
  skip: skipInTest
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limiterResponse,
  skip: skipInTest
});

export const supportChatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limiterResponse,
  skip: skipInTest
});
