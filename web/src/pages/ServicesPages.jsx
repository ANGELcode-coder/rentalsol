import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ProviderCard } from '../components/Cards';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';
import WhatsAppButton from '../components/WhatsAppButton';
import { CITIES, formatFcfa, labelize } from '../utils/format';

export function ServicesPage() {
  const { t, lang } = useLanguage();
  const [params] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [providers, setProviders] = useState([]);
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const [q] = useState(params.get('q') || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(nextType = type, nextCity = city) {
    setLoading(true);
    setError('');
    try {
      const [catRes, providerRes] = await Promise.all([
        api.get('/services/categories'),
        api.get('/services/providers', {
          params: {
            type: nextType || undefined,
            city: nextCity || undefined,
            q: q || undefined,
            limit: 20
          }
        })
      ]);
      setCategories(catRes.data.categories || []);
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
      api.get('/services/categories'),
      api.get('/services/providers', { params: { q: q || undefined, limit: 20 } })
    ])
      .then(([catRes, providerRes]) => {
        if (cancelled) return;
        setCategories(catRes.data.categories || []);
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
  }, [q, t]);

  return (
    <>
      <PageHeader title={t('services.title')} subtitle={t('services.subtitle')} />
      <form
        className="filters card card-body"
        onSubmit={(event) => {
          event.preventDefault();
          load(type, city);
        }}
      >
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">{t('services.category')}</option>
          {categories.map((category) => (
            <option
              key={category.key}
              value={
                category.key === 'cleaning' ? 'janitor' : category.key === 'caregiving' ? 'caregiver' : category.key
              }
            >
              {lang === 'fr' ? category.labelFr : category.labelEn}
            </option>
          ))}
        </select>
        <select value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">{t('common.city')}</option>
          {CITIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button className="btn" type="submit">
          {t('common.search')}
        </button>
      </form>
      <div className="section">
        {loading ? <LoadingState /> : null}
        {error ? <ErrorState message={error} onRetry={() => load()} /> : null}
        {!loading && !error && !providers.length ? <EmptyState /> : null}
        {!loading && !error && providers.length ? (
          <div className="cards">
            {providers.map((provider) => (
              <ProviderCard key={provider._id} provider={provider} />
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}

export function ServiceDetailPage() {
  const { id } = useParams();
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [provider, setProvider] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    date: '',
    time: '',
    location: '',
    city: '',
    requirements: '',
    duration: '1'
  });
  const [feedback, setFeedback] = useState('');
  const [booking, setBooking] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/services/providers/${id}`);
      setProvider(res.data.provider);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/services/providers/${id}`)
      .then((res) => {
        if (cancelled) return;
        setProvider(res.data.provider);
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, t('common.error')));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  async function book(event) {
    event.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: `/services/${id}` } });
      return;
    }
    setFeedback('');
    try {
      const res = await api.post('/bookings', {
        serviceType: provider.type === 'janitor' ? 'cleaning' : provider.type,
        providerId: provider._id,
        location: form.location,
        city: form.city,
        date: form.date,
        time: form.time,
        requirements: form.requirements,
        duration: form.duration
      });
      setBooking(res.data.booking);
      setFeedback(`${t('services.booked')} ${res.data.booking.ref}`);
    } catch (err) {
      setFeedback(apiErrorMessage(err, t('common.error')));
    }
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!provider) return <EmptyState />;

  const rateUnit = provider.rateUnit || (provider.pricing?.hourly ? 'hour' : provider.pricing?.daily ? 'day' : 'job');
  const unitRate = Number(provider.rateXaf || provider.pricing?.hourly || provider.pricing?.daily || provider.catalogRateXaf || 0);
  const quantity = Math.max(1, Number(form.duration) || 1);
  const displayPrice = rateUnit === 'job' ? unitRate : unitRate * quantity;

  return (
    <>
      <p>
        <Link to="/services">{t('common.back')}</Link>
      </p>
      <PageHeader title={provider.userId?.name || labelize(provider.type)} subtitle={provider.bio} />
      <p className="meta">
        {labelize(provider.type)} · {t('common.rating')}: {provider.rating || 0} · {(provider.serviceAreas || []).join(', ')}
      </p>
      {unitRate ? <p className="price">{formatFcfa(unitRate, lang)}</p> : null}
      <section className="card card-body">
        <h2>{t('services.bookTitle')}</h2>
        {!user || user.role !== 'client' ? <p className="notice">{t('services.loginToBook')}</p> : null}
        <form className="stack" onSubmit={book}>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
          <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder={t('services.location')}
          />
          <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={t('common.city')} />
          <textarea
            value={form.requirements}
            onChange={(e) => setForm({ ...form, requirements: e.target.value })}
            placeholder={t('services.requirements')}
          />
          {rateUnit !== 'job' ? (
            <label>
              {rateUnit === 'day' ? t('services.durationDays') : t('services.durationHours')}
              <input
                type="number"
                min="1"
                max={rateUnit === 'day' ? 30 : 24}
                step="1"
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                required
              />
            </label>
          ) : null}
          <p className="price">
            {t('services.catalogPrice')}: {formatFcfa(displayPrice, lang)}
          </p>
          <button className="btn" type="submit" disabled={!user || user.role !== 'client'}>
            {t('services.book')}
          </button>
        </form>
        {feedback ? <p>{feedback}</p> : null}
        {booking ? (
          <div className="row section">
            <Link
              className="btn gold"
              to={`/checkout?amount=${booking.price}&bookingRef=${encodeURIComponent(booking.ref)}&description=${encodeURIComponent(booking.serviceType)}`}
            >
              {t('pay.payNow')}
            </Link>
            <WhatsAppButton
              phone={provider.userId?.whatsappNumber || provider.userId?.phone}
              kind="booking"
              vars={{ ref: booking.ref, service: booking.serviceType }}
              className="btn secondary"
            />
          </div>
        ) : (
          <WhatsAppButton
            phone={provider.userId?.whatsappNumber || provider.userId?.phone}
            kind="booking"
            vars={{ service: provider.type }}
            className="btn secondary"
          />
        )}
      </section>
    </>
  );
}
