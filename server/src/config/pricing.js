import { CONCIERGE_TYPES, SERVICE_CATEGORIES } from './constants.js';
import { errors } from '../utils/apiError.js';

export const QUOTE_STATUSES = ['pending_quote', 'quoted'];

export const DURATION_BOUNDS = {
  hour: { min: 1, max: 24 },
  day: { min: 1, max: 30 }
};

// Category keys used by bookings, plus provider-type aliases.
const SERVICE_TYPE_ALIASES = {
  cleaning: 'cleaning',
  janitor: 'cleaning',
  caregiving: 'caregiving',
  caregiver: 'caregiving',
  chef: 'chef',
  driver: 'driver',
  errand: 'errand',
  travel: 'travel',
  administrative: 'administrative',
  admin: 'administrative',
  bills: 'bills',
  bill: 'bills'
};

// Authoritative XAF catalog. Hourly/daily rates are multiplied by validated duration.
export const SERVICE_CATALOG = {
  cleaning: { unit: 'hour', hourlyXaf: 5000, priceXaf: 5000 },
  caregiving: { unit: 'hour', hourlyXaf: 6000, priceXaf: 6000 },
  chef: { unit: 'day', dailyXaf: 30000, priceXaf: 30000 },
  driver: { unit: 'hour', hourlyXaf: 4000, priceXaf: 4000 },
  errand: { unit: 'job', priceXaf: 5000 },
  travel: { unit: 'job', priceXaf: 15000 },
  administrative: { unit: 'job', priceXaf: 10000 },
  bills: { unit: 'job', priceXaf: 2500 }
};

export const CONCIERGE_CATALOG = {
  errand: { priceXaf: 5000, requiresQuote: false },
  delivery: { priceXaf: 4000, requiresQuote: false },
  airport: { priceXaf: 15000, requiresQuote: false },
  bill: { priceXaf: 2500, requiresQuote: false },
  admin: { priceXaf: 0, requiresQuote: true },
  travel: { priceXaf: 0, requiresQuote: true }
};

const PROVIDER_TYPE_TO_CATEGORY = {
  janitor: 'cleaning',
  caregiver: 'caregiving',
  chef: 'chef',
  driver: 'driver',
  errand: 'errand',
  travel: 'travel',
  administrative: 'administrative',
  bills: 'bills'
};

export function normalizeServiceType(serviceType) {
  const key = SERVICE_TYPE_ALIASES[String(serviceType || '').trim()];
  return key || null;
}

export function catalogForServiceType(serviceType) {
  const key = normalizeServiceType(serviceType);
  if (!key) return null;
  return SERVICE_CATALOG[key] || null;
}

export function catalogForProviderType(providerType) {
  const category = PROVIDER_TYPE_TO_CATEGORY[providerType] || normalizeServiceType(providerType);
  if (!category) return null;
  return SERVICE_CATALOG[category] || null;
}

export function catalogForConciergeType(type) {
  return CONCIERGE_CATALOG[type] || null;
}

export function publicServiceCategories() {
  return SERVICE_CATEGORIES.map((category) => {
    const catalog = SERVICE_CATALOG[category.key] || {};
    return {
      ...category,
      unit: catalog.unit || 'job',
      priceXaf: catalog.priceXaf || 0,
      hourlyXaf: catalog.hourlyXaf || 0,
      dailyXaf: catalog.dailyXaf || 0,
      currency: 'XAF'
    };
  });
}

export function publicConciergeCatalog() {
  return CONCIERGE_TYPES.map((type) => {
    const catalog = CONCIERGE_CATALOG[type] || { priceXaf: 0, requiresQuote: true };
    return {
      type,
      priceXaf: catalog.requiresQuote ? 0 : catalog.priceXaf,
      requiresQuote: Boolean(catalog.requiresQuote),
      quoteStatus: catalog.requiresQuote ? 'pending_quote' : 'quoted',
      currency: 'XAF'
    };
  });
}

function positiveInt(value) {
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount <= 0) return 0;
  return amount;
}

export function providerRate(provider) {
  const pricing = provider?.pricing || {};
  const hourly = positiveInt(pricing.hourly);
  if (hourly) return { unit: 'hour', rateXaf: hourly, source: 'provider' };
  const daily = positiveInt(pricing.daily);
  if (daily) return { unit: 'day', rateXaf: daily, source: 'provider' };
  const amount = positiveInt(pricing.amount);
  if (amount) return { unit: 'job', rateXaf: amount, source: 'provider' };
  return null;
}

export function presentProvider(provider) {
  const raw = typeof provider?.toObject === 'function' ? provider.toObject() : { ...provider };
  const catalog = catalogForProviderType(raw.type);
  const ownRate = providerRate(raw);
  const catalogRate = catalog
    ? {
        unit: catalog.unit,
        rateXaf: catalog.priceXaf,
        hourlyXaf: catalog.hourlyXaf || 0,
        dailyXaf: catalog.dailyXaf || 0
      }
    : null;
  const resolved = ownRate || (catalogRate ? { unit: catalogRate.unit, rateXaf: catalogRate.rateXaf, source: 'catalog' } : null);

  return {
    ...raw,
    rateXaf: resolved?.rateXaf || 0,
    rateUnit: resolved?.unit || catalog?.unit || 'job',
    rateSource: resolved?.source || 'catalog',
    catalogRateXaf: catalogRate?.rateXaf || 0,
    catalogUnit: catalogRate?.unit || 'job',
    currency: 'XAF'
  };
}

function parseQuantityToken(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw)) {
      throw errors.validation('duration must be a whole number', { duration: 'invalid' });
    }
    return { quantity: raw, hintedUnit: null };
  }

  const text = String(raw).trim().toLowerCase();
  const match = text.match(/^(\d+)\s*(h|hr|hrs|hour|hours|d|day|days)?$/);
  if (!match) {
    throw errors.validation('duration must be hours (1-24) or days (1-30)', { duration: 'invalid' });
  }
  const quantity = Number(match[1]);
  const suffix = match[2] || '';
  let hintedUnit = null;
  if (suffix.startsWith('h')) hintedUnit = 'hour';
  if (suffix.startsWith('d')) hintedUnit = 'day';
  return { quantity, hintedUnit };
}

export function resolveDuration(rawDuration, unit) {
  if (unit === 'job') {
    if (rawDuration !== undefined && rawDuration !== null && rawDuration !== '') {
      const parsed = parseQuantityToken(rawDuration);
      if (parsed && parsed.quantity !== 1) {
        throw errors.validation('this service is priced per job', { duration: 'invalid' });
      }
    }
    return { quantity: 1, unit: 'job' };
  }

  const bounds = DURATION_BOUNDS[unit];
  if (!bounds) {
    throw errors.validation('unsupported pricing unit', { duration: 'invalid' });
  }

  const parsed = parseQuantityToken(rawDuration);
  const quantity = parsed ? parsed.quantity : 1;
  if (parsed?.hintedUnit && parsed.hintedUnit !== unit) {
    throw errors.validation(`duration must be in ${unit}s for this service`, { duration: 'invalid' });
  }
  if (!Number.isInteger(quantity) || quantity < bounds.min || quantity > bounds.max) {
    throw errors.validation(
      unit === 'hour' ? 'duration hours must be an integer from 1 to 24' : 'duration days must be an integer from 1 to 30',
      { duration: 'invalid' }
    );
  }
  return { quantity, unit };
}

export function computeBookingPrice({ serviceType, provider, duration }) {
  const catalog = catalogForServiceType(serviceType) || (provider ? catalogForProviderType(provider.type) : null);
  if (!catalog && !provider) {
    throw errors.validation('Unknown service type', { serviceType: 'invalid' });
  }

  const ownRate = provider ? providerRate(provider) : null;
  const rate = ownRate || (catalog
    ? { unit: catalog.unit, rateXaf: catalog.priceXaf, source: 'catalog' }
    : null);

  if (!rate || !positiveInt(rate.rateXaf)) {
    throw errors.validation('No authoritative server price is available for this service', { price: 'unavailable' });
  }

  const resolved = resolveDuration(duration, rate.unit);
  const price = rate.rateXaf * resolved.quantity;
  if (!Number.isInteger(price) || price <= 0) {
    throw errors.validation('computed booking price must be a positive integer', { price: 'invalid' });
  }

  return {
    price,
    unit: resolved.unit,
    quantity: resolved.quantity,
    rateXaf: rate.rateXaf,
    rateSource: rate.source,
    serviceType: normalizeServiceType(serviceType) || PROVIDER_TYPE_TO_CATEGORY[provider?.type] || serviceType
  };
}

function quoteStatusMissing(request) {
  if (!request) return true;
  if (typeof request.$isDefault === 'function' && request.$isDefault('quoteStatus')) return true;
  return request.quoteStatus == null || request.quoteStatus === '';
}

/// Resolves quote state for current and legacy concierge documents.
/// Pre-quoteStatus records with cost > 0 are treated as quoted.
export function resolveConciergeQuoteStatus(request) {
  if (!quoteStatusMissing(request) && request.quoteStatus === 'quoted') return 'quoted';
  if (!quoteStatusMissing(request) && request.quoteStatus === 'pending_quote') return 'pending_quote';
  return Number(request?.cost) > 0 ? 'quoted' : 'pending_quote';
}

export function isConciergeAwaitingQuote(request) {
  return !(Number(request?.cost) > 0) || resolveConciergeQuoteStatus(request) === 'pending_quote';
}

export function quoteConciergeOnCreate(type) {
  const catalog = catalogForConciergeType(type);
  if (!catalog) {
    throw errors.validation('Invalid concierge type', { type });
  }
  if (catalog.requiresQuote || !positiveInt(catalog.priceXaf)) {
    return { cost: 0, quoteStatus: 'pending_quote' };
  }
  return { cost: catalog.priceXaf, quoteStatus: 'quoted' };
}

export function assertPositiveXaf(value, field = 'cost') {
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw errors.validation(`${field} must be a positive integer XAF amount`, { [field]: 'invalid' });
  }
  return amount;
}
