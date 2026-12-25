/**
 * Seed wipes collections. Refuse that in production unless an explicit override is set.
 */
export function assertSeedAllowed({
  nodeEnv = process.env.NODE_ENV,
  allowFlag = process.env.SEED_ALLOW_PRODUCTION,
  argv = process.argv
} = {}) {
  const override =
    String(allowFlag || '').toLowerCase() === 'true' ||
    argv.includes('--allow-production');

  if (nodeEnv === 'production' && !override) {
    const err = new Error(
      'Refusing to seed: NODE_ENV is production. Pass --allow-production or set SEED_ALLOW_PRODUCTION=true to override.'
    );
    err.code = 'SEED_PRODUCTION_GUARD';
    throw err;
  }
}
