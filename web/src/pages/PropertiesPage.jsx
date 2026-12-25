import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ListingCard } from '../components/Cards';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/Ui';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';
import { CITIES, LISTING_STATUSES } from '../utils/format';

const emptyFilters = {
  q: '',
  city: '',
  neighbourhood: '',
  status: '',
  minPrice: '',
  maxPrice: '',
  minBeds: ''
};

export default function PropertiesPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ ...emptyFilters, q: params.get('q') || '' });
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(next = filters) {
    setLoading(true);
    setError('');
    try {
      const query = Object.fromEntries(Object.entries(next).filter(([, value]) => value !== ''));
      const res = await api.get('/listings', { params: { ...query, limit: 20 } });
      setListings(res.data.listings || []);
    } catch (err) {
      setError(apiErrorMessage(err, t('errors.network')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
    api
      .get('/listings', { params: { ...query, limit: 20 } })
      .then((res) => {
        if (!cancelled) setListings(res.data.listings || []);
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, t('errors.network')));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Initial load uses the starting filters, including ?q= from the homepage search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <>
      <PageHeader title={t('property.title')} subtitle={t('property.subtitle')} />
      <form
        className="filters card card-body"
        onSubmit={(event) => {
          event.preventDefault();
          load(filters);
        }}
      >
        <input value={filters.q} onChange={(e) => update('q', e.target.value)} placeholder={t('hero.searchPlaceholder')} />
        <select value={filters.city} onChange={(e) => update('city', e.target.value)}>
          <option value="">{t('common.city')}</option>
          {CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
        <input
          value={filters.neighbourhood}
          onChange={(e) => update('neighbourhood', e.target.value)}
          placeholder={t('common.quartier')}
        />
        <select value={filters.status} onChange={(e) => update('status', e.target.value)}>
          <option value="">{t('property.listingType')}</option>
          {LISTING_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`property.types.${status}`)}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="0"
          step="1"
          value={filters.minPrice}
          onChange={(e) => update('minPrice', e.target.value)}
          placeholder={t('property.minPrice')}
        />
        <input
          type="number"
          min="0"
          step="1"
          value={filters.maxPrice}
          onChange={(e) => update('maxPrice', e.target.value)}
          placeholder={t('property.maxPrice')}
        />
        <input
          type="number"
          min="0"
          step="1"
          value={filters.minBeds}
          onChange={(e) => update('minBeds', e.target.value)}
          placeholder={t('property.bedrooms')}
        />
        <button className="btn" type="submit">
          {t('common.search')}
        </button>
      </form>
      <div className="section">
        {loading ? <LoadingState /> : null}
        {error ? <ErrorState message={error} onRetry={() => load()} /> : null}
        {!loading && !error && !listings.length ? <EmptyState /> : null}
        {!loading && !error && listings.length ? (
          <div className="cards">
            {listings.map((listing) => (
              <ListingCard key={listing._id} listing={listing} />
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}
