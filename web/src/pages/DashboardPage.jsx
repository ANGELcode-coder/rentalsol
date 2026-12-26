import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ContactCta from '../components/ContactCta';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage, downloadPrivateFile, fetchPrivateBlobUrl, uploadFile } from '../services/api';
import { CITIES, JOB_CATEGORIES, JOB_TYPES, LISTING_STATUSES, LISTING_TYPES, formatFcfa, labelize } from '../utils/format';

function useTab(defaultTab) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || defaultTab;
  return [tab, (next) => setParams({ tab: next })];
}

function Tabs({ tabs, current, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" className={current === tab.id ? 'active' : ''} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return <LoadingState />;
  if (user.role === 'admin') return <AdminDashboard />;
  if (user.role === 'owner' || user.role === 'agent') return <OwnerDashboard />;
  if (user.role === 'provider') return <ProviderDashboard />;
  if (user.role === 'employer') return <EmployerDashboard />;
  if (user.role === 'client') return <ClientDashboard />;
  return <EmptyState message={t('dashboard.noAccess')} />;
}

function ClientDashboard() {
  const { t, lang } = useLanguage();
  const [tab, setTab] = useTab('bookings');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ticket, setTicket] = useState({ subject: '', message: '', category: 'question' });

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [bookings, requests, applications, enquiries, notifications, tickets] = await Promise.all([
        api.get('/bookings/mine'),
        api.get('/concierge/mine'),
        api.get('/jobs/mine/applications'),
        api.get('/listings/enquiries/submitted'),
        api.get('/notifications'),
        api.get('/tickets/mine')
      ]);
      setData({
        bookings: bookings.data.bookings || [],
        requests: requests.data.requests || [],
        applications: applications.data.applications || [],
        enquiries: enquiries.data.enquiries || [],
        notifications: notifications.data.notifications || [],
        tickets: tickets.data.tickets || []
      });
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get('/bookings/mine'),
      api.get('/concierge/mine'),
      api.get('/jobs/mine/applications'),
      api.get('/listings/enquiries/submitted'),
      api.get('/notifications'),
      api.get('/tickets/mine')
    ])
      .then(([bookings, requests, applications, enquiries, notifications, tickets]) => {
        if (cancelled) return;
        setData({
          bookings: bookings.data.bookings || [],
          requests: requests.data.requests || [],
          applications: applications.data.applications || [],
          enquiries: enquiries.data.enquiries || [],
          notifications: notifications.data.notifications || [],
          tickets: tickets.data.tickets || []
        });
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
  }, [t]);

  async function markRead(id) {
    await api.put(`/notifications/${id}/read`);
    load();
  }

  async function createTicket(event) {
    event.preventDefault();
    await api.post('/tickets', ticket);
    setTicket({ subject: '', message: '', category: 'question' });
    load();
  }

  const tabs = [
    { id: 'bookings', label: t('dashboard.bookings') },
    { id: 'requests', label: t('dashboard.requests') },
    { id: 'applications', label: t('dashboard.applications') },
    { id: 'enquiries', label: t('dashboard.enquiries') },
    { id: 'notifications', label: t('dashboard.notifications') },
    { id: 'tickets', label: t('dashboard.tickets') }
  ];

  return (
    <>
      <PageHeader title={t('dashboard.client')} />
      <Tabs tabs={tabs} current={tab} onChange={setTab} />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!loading && !error && tab === 'bookings' ? (
        <ItemList
          items={data.bookings}
          render={(item) => (
            <>
              <strong>{item.ref}</strong> <StatusBadge status={item.status} />
              <p className="meta">
                {item.serviceType} · {formatFcfa(item.price, lang)}
              </p>
              {item.paymentStatus !== 'paid' ? (
                <Link
                  className="btn small"
                  to={`/checkout?amount=${item.price}&bookingRef=${encodeURIComponent(item.ref)}&description=${encodeURIComponent(item.serviceType)}`}
                >
                  {t('dashboard.pay')}
                </Link>
              ) : null}
            </>
          )}
        />
      ) : null}
      {!loading && !error && tab === 'requests' ? (
        <ItemList
          items={data.requests}
          render={(item) => (
            <>
              <strong>{item.ref}</strong> <StatusBadge status={item.status} />
              <p>{item.details}</p>
              {Number(item.cost) <= 0 || item.quoteStatus === 'pending_quote' ? (
                <p className="badge">{t('concierge.awaitingQuote')}</p>
              ) : (
                <>
                  <p className="price">{formatFcfa(item.cost, lang)}</p>
                  {item.paymentStatus !== 'paid' ? (
                    <Link
                      className="btn small"
                      to={`/checkout?amount=${item.cost}&conciergeRef=${encodeURIComponent(item.ref)}&description=${encodeURIComponent(item.type)}`}
                    >
                      {t('dashboard.pay')}
                    </Link>
                  ) : null}
                </>
              )}
            </>
          )}
        />
      ) : null}
      {!loading && !error && tab === 'applications' ? (
        <ItemList
          items={data.applications}
          render={(item) => (
            <>
              <strong>{item.jobId?.title}</strong> <StatusBadge status={item.status} />
            </>
          )}
        />
      ) : null}
      {!loading && !error && tab === 'enquiries' ? (
        <ItemList
          items={data.enquiries}
          render={(item) => (
            <>
              <strong>{item.listingId?.title}</strong>
              <p>{item.message}</p>
            </>
          )}
        />
      ) : null}
      {!loading && !error && tab === 'notifications' ? (
        <div className="table-list">
          <button className="btn secondary" type="button" onClick={() => api.put('/notifications/read-all').then(load)}>
            {t('dashboard.markAll')}
          </button>
          {(data.notifications || []).map((item) => (
            <article key={item._id} className="card card-body">
              <strong>{item.title}</strong>
              <p>{item.message}</p>
              {!item.read ? (
                <button className="btn small" type="button" onClick={() => markRead(item._id)}>
                  {t('dashboard.markRead')}
                </button>
              ) : null}
            </article>
          ))}
          {!data.notifications?.length ? <EmptyState /> : null}
        </div>
      ) : null}
      {!loading && !error && tab === 'tickets' ? (
        <div className="stack">
          <ContactCta compact />
          <form className="card card-body stack" onSubmit={createTicket}>
            <h3>{t('dashboard.newTicket')}</h3>
            <input
              value={ticket.subject}
              onChange={(e) => setTicket({ ...ticket, subject: e.target.value })}
              placeholder={t('dashboard.subject')}
              required
            />
            <textarea
              value={ticket.message}
              onChange={(e) => setTicket({ ...ticket, message: e.target.value })}
              placeholder={t('dashboard.message')}
              required
            />
            <button className="btn" type="submit">
              {t('common.submit')}
            </button>
          </form>
          <ItemList
            items={data.tickets}
            render={(item) => (
              <>
                <strong>{item.ref}</strong> <StatusBadge status={item.status} />
                <p>{item.subject}</p>
              </>
            )}
          />
        </div>
      ) : null}
    </>
  );
}

function OwnerDashboard() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const [tab, setTab] = useTab('listings');
  const [listings, setListings] = useState([]);
  const [stats, setStats] = useState(null);
  const [enquiries, setEnquiries] = useState([]);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const blank = {
    title: '',
    description: '',
    category: 'apartment',
    status: 'rent',
    address: '',
    city: 'Douala',
    neighbourhood: '',
    bedrooms: 1,
    bathrooms: 1,
    price: '',
    photos: []
  };
  const [form, setForm] = useState(blank);
  const [feedback, setFeedback] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const mine = await api.get('/listings/mine');
      setListings(mine.data.listings || []);
      const enquiryRes = await api.get('/listings/enquiries/mine');
      setEnquiries(enquiryRes.data.enquiries || []);
      if (user.status === 'active') {
        const statsRes = await api.get('/listings/stats/mine');
        setStats(statsRes.data.stats);
      }
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/listings/mine'), api.get('/listings/enquiries/mine')])
      .then(async ([mine, enquiryRes]) => {
        if (cancelled) return;
        setListings(mine.data.listings || []);
        setEnquiries(enquiryRes.data.enquiries || []);
        if (user.status === 'active') {
          const statsRes = await api.get('/listings/stats/mine');
          if (!cancelled) setStats(statsRes.data.stats);
        }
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
  }, [t, user.status]);

  async function onPhotos(event) {
    const files = Array.from(event.target.files || []);
    const urls = [];
    for (const file of files) {
      const uploaded = await uploadFile(file, 'listing');
      urls.push(uploaded.data.url);
    }
    setForm((current) => ({ ...current, photos: [...current.photos, ...urls] }));
  }

  async function saveListing(event) {
    event.preventDefault();
    setFeedback('');
    const payload = { ...form, price: Number(form.price), bedrooms: Number(form.bedrooms), bathrooms: Number(form.bathrooms) };
    try {
      if (editing) await api.put(`/listings/${editing}`, payload);
      else await api.post('/listings', payload);
      setFeedback(t('listingForm.created'));
      setForm(blank);
      setEditing(null);
      load();
    } catch (err) {
      setFeedback(apiErrorMessage(err, t('common.error')));
    }
  }

  function startEdit(listing) {
    setEditing(listing._id);
    setForm({
      title: listing.title,
      description: listing.description,
      category: listing.category,
      status: listing.status,
      address: listing.address,
      city: listing.city,
      neighbourhood: listing.neighbourhood || '',
      bedrooms: listing.bedrooms || 0,
      bathrooms: listing.bathrooms || 0,
      price: listing.price,
      photos: listing.photos || []
    });
    setTab('form');
  }

  const tabs = [
    { id: 'listings', label: t('dashboard.listings') },
    { id: 'form', label: editing ? t('dashboard.editListing') : t('dashboard.newListing') },
    { id: 'enquiries', label: t('dashboard.incoming') }
  ];

  return (
    <>
      <PageHeader title={t('dashboard.owner')} />
      {stats ? (
        <div className="stat-grid section">
          <div className="stat">
            <strong>{stats.total}</strong>
            <p className="meta">{t('dashboard.listings')}</p>
          </div>
          <div className="stat">
            <strong>{stats.views}</strong>
            <p className="meta">{t('common.views')}</p>
          </div>
          <div className="stat">
            <strong>{stats.leads}</strong>
            <p className="meta">{t('dashboard.enquiries')}</p>
          </div>
          <div className="stat">
            <strong>{stats.active}</strong>
            <p className="meta">{t('status.active')}</p>
          </div>
        </div>
      ) : null}
      <Tabs tabs={tabs} current={tab} onChange={setTab} />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!loading && tab === 'listings' ? (
        <ItemList
          items={listings}
          render={(item) => (
            <>
              <strong>{item.title}</strong> <StatusBadge status={item.state} />
              <p className="price">{formatFcfa(item.price, lang)}</p>
              <p className="meta">
                {item.viewCount || 0} {t('common.views')}
              </p>
              <button className="btn small" type="button" onClick={() => startEdit(item)}>
                {t('dashboard.editListing')}
              </button>
            </>
          )}
        />
      ) : null}
      {tab === 'form' ? (
        <form className="card card-body stack" onSubmit={saveListing}>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t('listingForm.title')} required />
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder={t('listingForm.description')}
            required
          />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {LISTING_TYPES.map((item) => (
              <option key={item} value={item}>
                {labelize(item)}
              </option>
            ))}
          </select>
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {LISTING_STATUSES.map((item) => (
              <option key={item} value={item}>
                {t(`property.types.${item}`)}
              </option>
            ))}
          </select>
          <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={t('listingForm.address')} required />
          <select value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}>
            {CITIES.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <input
            value={form.neighbourhood}
            onChange={(e) => setForm({ ...form, neighbourhood: e.target.value })}
            placeholder={t('common.quartier')}
          />
          <input type="number" value={form.bedrooms} onChange={(e) => setForm({ ...form, bedrooms: e.target.value })} />
          <input type="number" value={form.bathrooms} onChange={(e) => setForm({ ...form, bathrooms: e.target.value })} />
          <input
            type="number"
            min="0"
            step="1"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            placeholder={t('listingForm.price')}
            required
          />
          <label>
            {t('listingForm.photos')}
            <input type="file" accept="image/*" multiple onChange={onPhotos} />
          </label>
          <p className="meta">{form.photos.length} photos</p>
          <button className="btn" type="submit">
            {t('common.save')}
          </button>
          {feedback ? <p>{feedback}</p> : null}
        </form>
      ) : null}
      {!loading && tab === 'enquiries' ? (
        <ItemList
          items={enquiries}
          render={(item) => (
            <>
              <strong>{item.listingId?.title}</strong>
              <p>
                {item.channel}: {item.message || item.phone || item.whatsappNumber}
              </p>
            </>
          )}
        />
      ) : null}
    </>
  );
}

function ProviderDashboard() {
  const { t } = useLanguage();
  const [tab, setTab] = useTab('profile');
  const [profile, setProfile] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({ type: 'janitor', bio: '', skills: '', serviceAreas: '', hourly: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      try {
        const me = await api.get('/services/providers/me/profile');
        setProfile(me.data.provider);
        setForm({
          type: me.data.provider.type,
          bio: me.data.provider.bio || '',
          skills: (me.data.provider.skills || []).join(', '),
          serviceAreas: (me.data.provider.serviceAreas || []).join(', '),
          hourly: me.data.provider.pricing?.hourly || ''
        });
      } catch {
        setProfile(null);
      }
      try {
        const bookingRes = await api.get('/bookings/providers/mine');
        setBookings(bookingRes.data.bookings || []);
      } catch {
        setBookings([]);
      }
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([api.get('/services/providers/me/profile'), api.get('/bookings/providers/mine')])
      .then(([profileResult, bookingResult]) => {
        if (cancelled) return;
        if (profileResult.status === 'fulfilled') {
          const next = profileResult.value.data.provider;
          setProfile(next);
          setForm({
            type: next.type,
            bio: next.bio || '',
            skills: (next.skills || []).join(', '),
            serviceAreas: (next.serviceAreas || []).join(', '),
            hourly: next.pricing?.hourly || ''
          });
        }
        if (bookingResult.status === 'fulfilled') {
          setBookings(bookingResult.value.data.bookings || []);
        }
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
  }, [t]);

  async function saveProfile(event) {
    event.preventDefault();
    const payload = {
      type: form.type,
      bio: form.bio,
      skills: form.skills.split(',').map((item) => item.trim()).filter(Boolean),
      serviceAreas: form.serviceAreas.split(',').map((item) => item.trim()).filter(Boolean),
      pricing: { hourly: Number(form.hourly) || 0 }
    };
    try {
      if (profile) await api.put('/services/providers/me', payload);
      else await api.post('/services/providers', payload);
      setFeedback(t('providerForm.saved'));
      load();
    } catch (err) {
      setFeedback(apiErrorMessage(err, t('common.error')));
    }
  }

  async function updateStatus(ref, status) {
    await api.put(`/bookings/${ref}/status`, { status });
    load();
  }

  return (
    <>
      <PageHeader title={t('dashboard.provider')} />
      <Tabs
        tabs={[
          { id: 'profile', label: t('dashboard.profile') },
          { id: 'bookings', label: t('dashboard.incomingBookings') }
        ]}
        current={tab}
        onChange={setTab}
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {tab === 'profile' ? (
        <form className="card card-body stack" onSubmit={saveProfile}>
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {['janitor', 'caregiver', 'chef', 'driver', 'errand'].map((item) => (
              <option key={item} value={item}>
                {labelize(item)}
              </option>
            ))}
          </select>
          <textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder={t('providerForm.bio')} />
          <input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder={t('providerForm.skills')} />
          <input
            value={form.serviceAreas}
            onChange={(e) => setForm({ ...form, serviceAreas: e.target.value })}
            placeholder={t('providerForm.areas')}
          />
          <input
            type="number"
            min="0"
            step="1"
            value={form.hourly}
            onChange={(e) => setForm({ ...form, hourly: e.target.value })}
            placeholder={t('providerForm.hourly')}
          />
          <button className="btn" type="submit">
            {t('common.save')}
          </button>
          {feedback ? <p>{feedback}</p> : null}
        </form>
      ) : null}
      {tab === 'bookings' ? (
        <ItemList
          items={bookings}
          render={(item) => (
            <>
              <strong>{item.ref}</strong> <StatusBadge status={item.status} />
              <div className="row">
                {['confirmed', 'in_progress', 'completed', 'cancelled'].map((status) => (
                  <button key={status} className="btn small secondary" type="button" onClick={() => updateStatus(item.ref, status)}>
                    {t(`status.${status}`)}
                  </button>
                ))}
              </div>
            </>
          )}
        />
      ) : null}
    </>
  );
}

function EmployerDashboard() {
  const { t } = useLanguage();
  const [tab, setTab] = useTab('jobs');
  const [jobs, setJobs] = useState([]);
  const [selected, setSelected] = useState(null);
  const [applications, setApplications] = useState([]);
  const [form, setForm] = useState({
    title: '',
    category: 'domestic',
    location: 'Douala',
    city: 'Douala',
    type: 'full_time',
    description: '',
    requirements: '',
    salary: ''
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/jobs/mine');
      setJobs(res.data.jobs || []);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .get('/jobs/mine')
      .then((res) => {
        if (!cancelled) setJobs(res.data.jobs || []);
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
  }, [t]);

  async function postJob(event) {
    event.preventDefault();
    try {
      await api.post('/jobs', form);
      setFeedback(t('jobForm.created'));
      setTab('jobs');
      load();
    } catch (err) {
      setFeedback(apiErrorMessage(err, t('common.error')));
    }
  }

  async function openApplicants(job) {
    setSelected(job);
    const res = await api.get(`/jobs/${job._id}/applications`);
    setApplications(res.data.applications || []);
    setTab('applicants');
  }

  return (
    <>
      <PageHeader title={t('dashboard.employer')} />
      <Tabs
        tabs={[
          { id: 'jobs', label: t('dashboard.myJobs') },
          { id: 'form', label: t('dashboard.postJob') },
          { id: 'applicants', label: t('dashboard.applicants') }
        ]}
        current={tab}
        onChange={setTab}
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {tab === 'jobs' ? (
        <ItemList
          items={jobs}
          render={(item) => (
            <>
              <strong>{item.title}</strong> <StatusBadge status={item.status} />
              <button className="btn small" type="button" onClick={() => openApplicants(item)}>
                {t('dashboard.applicants')}
              </button>
            </>
          )}
        />
      ) : null}
      {tab === 'form' ? (
        <form className="card card-body stack" onSubmit={postJob}>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t('jobForm.title')} required />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {JOB_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {labelize(item)}
              </option>
            ))}
          </select>
          <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {JOB_TYPES.map((item) => (
              <option key={item} value={item}>
                {labelize(item)}
              </option>
            ))}
          </select>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder={t('jobForm.description')}
            required
          />
          <textarea
            value={form.requirements}
            onChange={(e) => setForm({ ...form, requirements: e.target.value })}
            placeholder={t('jobForm.requirements')}
          />
          <input value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} placeholder={t('jobForm.salary')} />
          <button className="btn" type="submit">
            {t('common.submit')}
          </button>
          {feedback ? <p>{feedback}</p> : null}
        </form>
      ) : null}
      {tab === 'applicants' ? (
        selected ? (
          <ItemList
            items={applications}
            render={(item) => (
              <>
                <strong>{item.seekerId?.name}</strong> <StatusBadge status={item.status} />
                <p>{item.coverLetter}</p>
                <button
                  className="btn small"
                  type="button"
                  onClick={() => downloadPrivateFile(item.cvUrl, `${item.seekerId?.name || 'cv'}-cv`)}
                >
                  {t('common.download')} CV
                </button>
              </>
            )}
          />
        ) : (
          <EmptyState />
        )
      ) : null}
    </>
  );
}

function AdminDashboard() {
  const { t, lang } = useLanguage();
  const [tab, setTab] = useTab('overview');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);
  const [providers, setProviders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [requests, setRequests] = useState([]);
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const [kycQueue, setKycQueue] = useState([]);
  const [kycNote, setKycNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewType, setPreviewType] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [stats, userRes, listingRes, providerRes, ticketRes, conciergeRes, kycRes] = await Promise.all([
        api.get('/admin/stats/overview'),
        api.get('/admin/users', { params: { limit: 50 } }),
        api.get('/admin/listings', { params: { limit: 50 } }),
        api.get('/admin/providers', { params: { limit: 50 } }),
        api.get('/admin/tickets', { params: { limit: 50 } }),
        api.get('/admin/concierge', { params: { limit: 50 } }),
        api.get('/admin/kyc', { params: { status: 'all', limit: 50 } })
      ]);
      setOverview(stats.data.overview);
      setUsers(userRes.data.users || []);
      setListings(listingRes.data.listings || []);
      setProviders(providerRes.data.providers || []);
      setTickets(ticketRes.data.tickets || []);
      setRequests(conciergeRes.data.requests || []);
      setKycQueue(kycRes.data.submissions || []);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get('/admin/stats/overview'),
      api.get('/admin/users', { params: { limit: 50 } }),
      api.get('/admin/listings', { params: { limit: 50 } }),
      api.get('/admin/providers', { params: { limit: 50 } }),
      api.get('/admin/tickets', { params: { limit: 50 } }),
      api.get('/admin/concierge', { params: { limit: 50 } }),
      api.get('/admin/kyc', { params: { status: 'all', limit: 50 } })
    ])
      .then(([statsRes, userRes, listingRes, providerRes, ticketRes, conciergeRes, kycRes]) => {
        if (cancelled) return;
        setOverview(statsRes.data.overview);
        setUsers(userRes.data.users || []);
        setListings(listingRes.data.listings || []);
        setProviders(providerRes.data.providers || []);
        setTickets(ticketRes.data.tickets || []);
        setRequests(conciergeRes.data.requests || []);
        setKycQueue(kycRes.data.submissions || []);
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
  }, [t]);

  const stats = useMemo(() => {
    if (!overview) return [];
    return [
      ['users', overview.users],
      ['listings', overview.listings],
      ['providers', overview.providers],
      ['bookings', overview.bookings],
      ['jobs', overview.jobs],
      ['concierge', overview.concierge],
      ['tickets', overview.openTickets],
      ['revenue', formatFcfa(overview.totalRevenueXaf, lang)]
    ];
  }, [overview, lang]);

  return (
    <>
      <PageHeader title={t('dashboard.admin')} />
      <Tabs
        tabs={[
          { id: 'overview', label: t('dashboard.overview') },
          { id: 'users', label: t('dashboard.users') },
          { id: 'listings', label: t('dashboard.moderation') },
          { id: 'services', label: t('dashboard.services') },
          { id: 'tickets', label: t('dashboard.ticketsAdmin') },
          { id: 'concierge', label: t('dashboard.conciergeAdmin') },
          { id: 'kyc', label: t('dashboard.kyc') }
        ]}
        current={tab}
        onChange={setTab}
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!loading && tab === 'overview' ? (
        <div className="stat-grid">
          {stats.map(([key, value]) => (
            <div key={key} className="stat">
              <strong>{value}</strong>
              <p className="meta">{key}</p>
            </div>
          ))}
        </div>
      ) : null}
      {!loading && tab === 'users' ? (
        <ItemList
          items={users}
          render={(item) => (
            <>
              <strong>{item.name}</strong> <StatusBadge status={item.status} />
              <p className="meta">
                {item.email} · {item.role}
              </p>
              <div className="row">
                <button className="btn small" type="button" onClick={() => api.put(`/admin/users/${item._id}/status`, { status: 'active' }).then(load)}>
                  {t('dashboard.approve')}
                </button>
                <button
                  className="btn small danger"
                  type="button"
                  onClick={() => api.put(`/admin/users/${item._id}/status`, { status: 'suspended' }).then(load)}
                >
                  {t('dashboard.suspend')}
                </button>
              </div>
            </>
          )}
        />
      ) : null}
      {!loading && tab === 'listings' ? (
        <ItemList
          items={listings}
          render={(item) => (
            <>
              <strong>{item.title}</strong> <StatusBadge status={item.state} />
              <div className="row">
                <button
                  className="btn small"
                  type="button"
                  onClick={() => api.put(`/admin/listings/${item._id}/status`, { status: 'active' }).then(load)}
                >
                  {t('dashboard.activateListing')}
                </button>
                <button
                  className="btn small secondary"
                  type="button"
                  onClick={() => api.put(`/admin/listings/${item._id}/verify`, { verified: !item.verified }).then(load)}
                >
                  {item.verified ? t('dashboard.unverify') : t('dashboard.verify')}
                </button>
              </div>
            </>
          )}
        />
      ) : null}
      {!loading && tab === 'services' ? (
        <ItemList
          items={providers}
          render={(item) => (
            <>
              <strong>{item.userId?.name || labelize(item.type)}</strong>
              {item.verified ? <span className="badge verified">{t('common.verified')}</span> : <StatusBadge status="pending" />}
              <button
                className="btn small"
                type="button"
                onClick={() => api.put(`/admin/providers/${item._id}/verify`, { verified: !item.verified }).then(load)}
              >
                {item.verified ? t('dashboard.unverify') : t('dashboard.verify')}
              </button>
            </>
          )}
        />
      ) : null}
      {!loading && tab === 'tickets' ? (
        <ItemList
          items={tickets}
          render={(item) => (
            <>
              <strong>{item.ref}</strong> <StatusBadge status={item.status} />
              <p>{item.subject}</p>
              <button
                className="btn small"
                type="button"
                onClick={() => api.put(`/admin/tickets/${item.ref}/status`, { status: 'resolved' }).then(load)}
              >
                {t('status.resolved')}
              </button>
            </>
          )}
        />
      ) : null}
      {!loading && tab === 'kyc' ? (
        <div className="table-list section">
          <label>
            {t('dashboard.kycNote')}
            <input value={kycNote} onChange={(e) => setKycNote(e.target.value)} />
          </label>
          {previewUrl ? (
            <div className="card card-body">
              {previewType.startsWith('image/') ? (
                <img src={previewUrl} alt={t('dashboard.kycPreview')} className="kyc-preview-image" />
              ) : (
                <object data={previewUrl} type={previewType || 'application/pdf'} className="kyc-preview">
                  <a href={previewUrl} target="_blank" rel="noreferrer">
                    {t('common.download')}
                  </a>
                </object>
              )}
              {previewDoc ? (
                <div className="row">
                  <button
                    className="btn small"
                    type="button"
                    disabled={downloadBusy}
                    onClick={async () => {
                      setDownloadBusy(true);
                      try {
                        await downloadPrivateFile(previewDoc.url, previewDoc.originalName || 'kyc-document');
                      } catch (err) {
                        setError(apiErrorMessage(err, t('common.error')));
                      } finally {
                        setDownloadBusy(false);
                      }
                    }}
                  >
                    {downloadBusy ? t('common.loading') : t('dashboard.kycDownload')}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          {kycQueue.map((item) => (
            <article key={item.id} className="card card-body">
              <strong>{item.name}</strong> <StatusBadge status={item.kycStatus} />
              <p className="meta">
                {item.email} · {item.role}
              </p>
              <div className="row">
                {(item.kycDocuments || []).map((doc) => (
                  <button
                    key={doc.uploadId}
                    className="btn small secondary"
                    type="button"
                    onClick={async () => {
                      const blobUrl = await fetchPrivateBlobUrl(doc.url);
                      setPreviewType(doc.mimeType || '');
                      setPreviewUrl(blobUrl);
                      setPreviewDoc({ url: doc.url, originalName: doc.originalName || 'kyc-document' });
                    }}
                  >
                    {t('dashboard.kycPreview')}: {doc.originalName || 'KYC'}
                  </button>
                ))}
              </div>
              {item.kycStatus === 'pending' ? (
                <div className="row">
                  <button
                    className="btn small"
                    type="button"
                    onClick={() =>
                      api.patch(`/admin/kyc/${item.id}`, { status: 'approved', note: kycNote }).then(load)
                    }
                  >
                    {t('dashboard.kycApprove')}
                  </button>
                  <button
                    className="btn small danger"
                    type="button"
                    onClick={() =>
                      api.patch(`/admin/kyc/${item.id}`, { status: 'rejected', note: kycNote }).then(load)
                    }
                  >
                    {t('dashboard.kycReject')}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
          {!kycQueue.length ? <EmptyState /> : null}
        </div>
      ) : null}
      {!loading && tab === 'concierge' ? (
        <ItemList
          items={requests}
          render={(item) => {
            const draft = quoteDrafts[item._id] || { cost: item.cost || '', quoteNotes: item.quoteNotes || '' };
            return (
              <>
                <strong>{item.ref}</strong> <StatusBadge status={item.status} />
                {Number(item.cost) <= 0 || item.quoteStatus === 'pending_quote' ? (
                  <span className="badge">{t('concierge.awaitingQuote')}</span>
                ) : (
                  <p className="price">{formatFcfa(item.cost, lang)}</p>
                )}
                <p>{item.details}</p>
                <form
                  className="stack"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    await api.patch(`/admin/concierge/${item._id}/quote`, {
                      cost: Number(draft.cost),
                      quoteNotes: draft.quoteNotes
                    });
                    load();
                  }}
                >
                  <label>
                    {t('dashboard.setQuote')}
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={draft.cost}
                      onChange={(e) =>
                        setQuoteDrafts((current) => ({
                          ...current,
                          [item._id]: { ...draft, cost: e.target.value }
                        }))
                      }
                      required
                    />
                  </label>
                  <label>
                    {t('dashboard.quoteNotes')}
                    <input
                      value={draft.quoteNotes}
                      onChange={(e) =>
                        setQuoteDrafts((current) => ({
                          ...current,
                          [item._id]: { ...draft, quoteNotes: e.target.value }
                        }))
                      }
                    />
                  </label>
                  <button className="btn small" type="submit">
                    {t('dashboard.setQuote')}
                  </button>
                </form>
                <button
                  className="btn small"
                  type="button"
                  onClick={() => api.put(`/concierge/${item.ref}/status`, { status: 'under_review' }).then(load)}
                >
                  {t('dashboard.updateStatus')}
                </button>
              </>
            );
          }}
        />
      ) : null}
    </>
  );
}

function ItemList({ items, render }) {
  if (!items?.length) return <EmptyState />;
  return (
    <div className="table-list section">
      {items.map((item) => (
        <article key={item._id || item.ref} className="card card-body">
          {render(item)}
        </article>
      ))}
    </div>
  );
}
