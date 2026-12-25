import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { JobCard } from '../components/Cards';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage, uploadFile } from '../services/api';
import { JOB_CATEGORIES, JOB_TYPES, labelize } from '../utils/format';

export function JobsPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const [jobs, setJobs] = useState([]);
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/jobs', {
        params: { q: q || undefined, category: category || undefined, location: location || undefined, limit: 20 }
      });
      setJobs(res.data.jobs || []);
    } catch (err) {
      setError(apiErrorMessage(err, t('errors.network')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .get('/jobs', { params: { q: q || undefined, limit: 20 } })
      .then((res) => {
        if (!cancelled) setJobs(res.data.jobs || []);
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
    // Initial load includes homepage ?q=.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <PageHeader title={t('jobs.title')} subtitle={t('jobs.subtitle')} />
      <form
        className="filters card card-body"
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('hero.searchPlaceholder')} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t('jobs.category')}</option>
          {JOB_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {labelize(item)}
            </option>
          ))}
        </select>
        <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t('jobs.location')} />
        <button className="btn" type="submit">
          {t('common.search')}
        </button>
      </form>
      <div className="section">
        {loading ? <LoadingState /> : null}
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {!loading && !error && !jobs.length ? <EmptyState /> : null}
        {!loading && !error && jobs.length ? (
          <div className="cards">
            {jobs.map((job) => (
              <JobCard key={job._id} job={job} />
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}

export function JobDetailPage() {
  const { id } = useParams();
  const { t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [file, setFile] = useState(null);
  const [feedback, setFeedback] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/jobs/${id}`);
      setJob(res.data.job);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/jobs/${id}`)
      .then((res) => {
        if (!cancelled) setJob(res.data.job);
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

  async function apply(event) {
    event.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: `/jobs/${id}` } });
      return;
    }
    if (!file) {
      setFeedback(t('common.required'));
      return;
    }
    setFeedback('');
    try {
      const uploaded = await uploadFile(file, 'cv');
      await api.post(`/jobs/${id}/apply`, { cvUrl: uploaded.data.url, coverLetter });
      setFeedback(t('jobs.applied'));
    } catch (err) {
      setFeedback(apiErrorMessage(err, t('common.error')));
    }
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!job) return <EmptyState />;

  return (
    <>
      <p>
        <Link to="/jobs">{t('common.back')}</Link>
      </p>
      <PageHeader title={job.title} subtitle={`${job.location}${job.city ? ` · ${job.city}` : ''}`} />
      <p className="meta">
        {labelize(job.category)} · {labelize(job.type || JOB_TYPES[0])}
      </p>
      {job.salary ? (
        <p>
          {t('jobs.salary')}: {job.salary}
        </p>
      ) : null}
      <p>{job.description}</p>
      {job.requirements ? (
        <p>
          <strong>{t('jobs.requirements')}:</strong> {job.requirements}
        </p>
      ) : null}
      <section className="card card-body section">
        <h2>{t('jobs.apply')}</h2>
        {!user ? <p className="notice">{t('jobs.loginHint')}</p> : null}
        <form className="stack" onSubmit={apply}>
          <label>
            {t('jobs.cv')}
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <textarea
            value={coverLetter}
            onChange={(e) => setCoverLetter(e.target.value)}
            placeholder={t('jobs.coverLetter')}
          />
          <button className="btn" type="submit">
            {t('jobs.apply')}
          </button>
        </form>
        {feedback ? <p>{feedback}</p> : null}
      </section>
    </>
  );
}
