import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader, StatusBadge } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';
import WhatsAppButton from '../components/WhatsAppButton';
import { formatFcfa } from '../utils/format';

const TYPES = ['errand', 'delivery', 'airport', 'admin', 'travel', 'bill'];

function isAwaitingQuote(request) {
  return !request || Number(request.cost) <= 0 || request.quoteStatus === 'pending_quote';
}

export default function ConciergePage() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    type: 'errand',
    details: '',
    location: '',
    city: '',
    date: '',
    time: ''
  });
  const [catalog, setCatalog] = useState([]);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState('');
  const [ref, setRef] = useState('');
  const [tracked, setTracked] = useState(null);
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api
      .get('/concierge/catalog')
      .then((res) => {
        if (!cancelled) setCatalog(res.data.catalog || []);
      })
      .catch(() => {
        if (!cancelled) setCatalog([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCatalog = useMemo(
    () => catalog.find((item) => item.type === form.type) || null,
    [catalog, form.type]
  );

  async function submit(event) {
    event.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: '/concierge' } });
      return;
    }
    setError('');
    try {
      const res = await api.post('/concierge', form);
      setCreated(res.data.request);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    }
  }

  async function track(event) {
    event.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: '/concierge' } });
      return;
    }
    setTrackError('');
    setTracked(null);
    try {
      const res = await api.get(`/concierge/${ref.trim()}`);
      setTracked(res.data.request);
    } catch (err) {
      setTrackError(apiErrorMessage(err, t('common.error')));
    }
  }

  return (
    <>
      <PageHeader title={t('concierge.title')} subtitle={t('concierge.subtitle')} />
      <p className="notice">{t('concierge.fr53')}</p>
      {!user || user.role !== 'client' ? <p className="notice">{t('concierge.loginHint')}</p> : null}
      <section className="card card-body section">
        <form className="stack" onSubmit={submit}>
          <label>
            {t('concierge.type')}
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`concierge.types.${type}`)}
                </option>
              ))}
            </select>
          </label>
          {selectedCatalog?.requiresQuote ? (
            <p className="badge">{t('concierge.awaitingQuote')}</p>
          ) : selectedCatalog?.priceXaf ? (
            <p className="price">
              {t('concierge.catalogPrice')}: {formatFcfa(selectedCatalog.priceXaf, lang)}
            </p>
          ) : null}
          <textarea
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
            placeholder={t('concierge.details')}
            required
          />
          <input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder={t('concierge.location')}
          />
          <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={t('common.city')} />
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <button className="btn" type="submit" disabled={!user || user.role !== 'client'}>
            {t('concierge.submit')}
          </button>
        </form>
        {created ? (
          <div className="stack">
            <p>
              {t('concierge.created')} <strong>{created.ref}</strong>
            </p>
            {isAwaitingQuote(created) ? (
              <p className="badge">{t('concierge.awaitingQuote')}</p>
            ) : (
              <Link
                className="btn gold"
                to={`/checkout?amount=${created.cost}&conciergeRef=${encodeURIComponent(created.ref)}&description=${encodeURIComponent(created.type)}`}
              >
                {t('pay.payNow')}
              </Link>
            )}
            <WhatsAppButton kind="concierge" vars={{ ref: created.ref, type: created.type }} className="btn secondary" />
          </div>
        ) : (
          <WhatsAppButton kind="concierge" className="btn secondary" />
        )}
        {error ? <p className="hint">{error}</p> : null}
      </section>
      <section className="card card-body section">
        <h2>{t('concierge.track')}</h2>
        <form className="stack" onSubmit={track}>
          <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={t('concierge.reference')} required />
          <button className="btn secondary" type="submit">
            {t('concierge.trackBtn')}
          </button>
        </form>
        {trackError ? <p className="hint">{trackError}</p> : null}
        {tracked ? (
          <div>
            <p>
              <strong>{tracked.ref}</strong> <StatusBadge status={tracked.status} />
            </p>
            <p>{t(`concierge.types.${tracked.type}`)}</p>
            <p>{tracked.details}</p>
            {isAwaitingQuote(tracked) ? (
              <p className="badge">{t('concierge.awaitingQuote')}</p>
            ) : (
              <p className="price">{formatFcfa(tracked.cost, lang)}</p>
            )}
            {!isAwaitingQuote(tracked) && tracked.paymentStatus !== 'paid' ? (
              <Link
                className="btn gold"
                to={`/checkout?amount=${tracked.cost}&conciergeRef=${encodeURIComponent(tracked.ref)}&description=${encodeURIComponent(tracked.type)}`}
              >
                {t('pay.payNow')}
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
