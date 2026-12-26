import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ListingCard, ProviderCard } from '../components/Cards';
import ContactCta from '../components/ContactCta';
import { EmptyState, ErrorState, LoadingState } from '../components/Ui';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';

export default function HomePage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [module, setModule] = useState('property');
  const [q, setQ] = useState('');
  const [listings, setListings] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [listingRes, providerRes] = await Promise.all([
        api.get('/listings', { params: { limit: 6, sort: 'newest' } }),
        api.get('/services/providers', { params: { limit: 6 } })
      ]);
      setListings(listingRes.data.listings || []);
      setProviders(providerRes.data.providers || []);
    } catch (err) {
      setError(apiErrorMessage(err, t('errors.network')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get('/listings', { params: { limit: 6, sort: 'newest' } }),
      api.get('/services/providers', { params: { limit: 6 } })
    ])
      .then(([listingRes, providerRes]) => {
        if (cancelled) return;
        setListings(listingRes.data.listings || []);
        setProviders(providerRes.data.providers || []);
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
  }, [t]);

  function onSearch(event) {
    event.preventDefault();
    const query = q.trim();
    if (module === 'services') navigate(`/services${query ? `?q=${encodeURIComponent(query)}` : ''}`);
    else if (module === 'jobs') navigate(`/jobs${query ? `?q=${encodeURIComponent(query)}` : ''}`);
    else if (module === 'concierge') navigate('/concierge');
    else navigate(`/properties${query ? `?q=${encodeURIComponent(query)}` : ''}`);
  }

  return (
    <>
      <section className="hero">
        <p className="kicker">{t('hero.kicker')}</p>
        <h1>{t('hero.title')}</h1>
        <p>{t('hero.subtitle')}</p>
        <form className="search-bar" onSubmit={onSearch}>
          <select value={module} onChange={(e) => setModule(e.target.value)} aria-label={t('hero.module')}>
            <option value="property">{t('modules.property')}</option>
            <option value="services">{t('modules.services')}</option>
            <option value="concierge">{t('modules.concierge')}</option>
            <option value="jobs">{t('modules.jobs')}</option>
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('hero.searchPlaceholder')} />
          <button className="btn gold" type="submit">
            {t('hero.search')}
          </button>
        </form>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>{t('home.categories')}</h2>
        </div>
        <div className="quick-grid">
          <Link className="quick-card" to="/properties">
            <strong>{t('modules.property')}</strong>
            <p className="meta">{t('property.subtitle')}</p>
          </Link>
          <Link className="quick-card" to="/services">
            <strong>{t('modules.services')}</strong>
            <p className="meta">{t('services.subtitle')}</p>
          </Link>
          <Link className="quick-card" to="/concierge">
            <strong>{t('modules.concierge')}</strong>
            <p className="meta">{t('concierge.subtitle')}</p>
          </Link>
          <Link className="quick-card" to="/jobs">
            <strong>{t('modules.jobs')}</strong>
            <p className="meta">{t('jobs.subtitle')}</p>
          </Link>
        </div>
      </section>

      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {!loading && !error ? (
        <>
          <section className="section">
            <div className="section-head">
              <h2>{t('home.featuredHomes')}</h2>
              <Link to="/properties">{t('home.viewAll')}</Link>
            </div>
            {listings.length ? (
              <div className="cards">
                {listings.map((listing) => (
                  <ListingCard key={listing._id} listing={listing} />
                ))}
              </div>
            ) : (
              <EmptyState />
            )}
          </section>
          <section className="section">
            <div className="section-head">
              <h2>{t('home.featuredServices')}</h2>
              <Link to="/services">{t('home.viewAll')}</Link>
            </div>
            {providers.length ? (
              <div className="cards">
                {providers.map((provider) => (
                  <ProviderCard key={provider._id} provider={provider} />
                ))}
              </div>
            ) : (
              <EmptyState />
            )}
          </section>
        </>
      ) : null}

      <section className="section">
        <ContactCta />
      </section>

      <section className="section">
        <h2>{t('home.valueTitle')}</h2>
        <div className="grid three">
          <article className="card card-body">
            <h3>{t('home.value1Title')}</h3>
            <p>{t('home.value1Body')}</p>
          </article>
          <article className="card card-body">
            <h3>{t('home.value2Title')}</h3>
            <p>{t('home.value2Body')}</p>
          </article>
          <article className="card card-body">
            <h3>{t('home.value3Title')}</h3>
            <p>{t('home.value3Body')}</p>
          </article>
        </div>
      </section>
    </>
  );
}
