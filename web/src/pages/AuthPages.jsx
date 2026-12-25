import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';

const ROLES = ['client', 'owner', 'agent', 'provider', 'employer'];

export function LoginPage() {
  const { t } = useLanguage();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
      navigate(location.state?.from || '/dashboard');
    } catch (err) {
      setError(apiErrorMessage(err, t('errors.login')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-body auth-card stack">
      <PageHeader title={t('auth.loginTitle')} />
      <form className="stack" onSubmit={onSubmit}>
        <label>
          {t('auth.email')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          {t('auth.password')}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error ? <p className="hint">{error}</p> : null}
        <button className="btn" type="submit" disabled={busy}>
          {t('auth.login')}
        </button>
      </form>
      <p>
        <Link to="/forgot-password">{t('auth.forgot')}</Link>
      </p>
      <p>
        {t('auth.noAccount')} <Link to="/register">{t('auth.register')}</Link>
      </p>
    </section>
  );
}

export function RegisterPage() {
  const { t, lang } = useLanguage();
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'client'
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (form.password.length < 8) {
      setError(t('auth.passwordMin'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await register({ ...form, language: lang });
      navigate('/dashboard');
    } catch (err) {
      setError(apiErrorMessage(err, t('errors.register')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-body auth-card">
      <PageHeader title={t('auth.registerTitle')} />
      <form className="stack" onSubmit={onSubmit}>
        <label>
          {t('auth.name')}
          <input value={form.name} onChange={(e) => update('name', e.target.value)} required />
        </label>
        <label>
          {t('auth.email')}
          <input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} required />
        </label>
        <label>
          {t('auth.phone')}
          <input value={form.phone} onChange={(e) => update('phone', e.target.value)} required />
        </label>
        <label>
          {t('auth.password')}
          <input type="password" value={form.password} onChange={(e) => update('password', e.target.value)} required />
        </label>
        <label>
          {t('auth.role')}
          <select value={form.role} onChange={(e) => update('role', e.target.value)}>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`auth.roles.${role}`)}
              </option>
            ))}
          </select>
        </label>
        {error ? <p className="hint">{error}</p> : null}
        <button className="btn" type="submit" disabled={busy}>
          {t('auth.register')}
        </button>
      </form>
      <p>
        {t('auth.hasAccount')} <Link to="/login">{t('auth.login')}</Link>
      </p>
    </section>
  );
}

export function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      await api.post('/auth/forgot-password', { email });
      setMessage(t('auth.resetSent'));
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    }
  }

  return (
    <section className="card card-body auth-card">
      <PageHeader title={t('auth.forgotTitle')} />
      <form className="stack" onSubmit={onSubmit}>
        <label>
          {t('auth.email')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        {message ? <p>{message}</p> : null}
        {error ? <p className="hint">{error}</p> : null}
        <button className="btn" type="submit">
          {t('auth.sendReset')}
        </button>
      </form>
      <p>
        <Link to="/reset-password">{t('auth.resetTitle')}</Link>
      </p>
    </section>
  );
}

export function ResetPasswordPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      setMessage(t('auth.resetOk'));
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    }
  }

  return (
    <section className="card card-body auth-card">
      <PageHeader title={t('auth.resetTitle')} />
      <form className="stack" onSubmit={onSubmit}>
        <label>
          {t('auth.token')}
          <input value={token} onChange={(e) => setToken(e.target.value)} required />
        </label>
        <label>
          {t('auth.newPassword')}
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
        </label>
        {message ? <p>{message}</p> : null}
        {error ? <p className="hint">{error}</p> : null}
        <button className="btn" type="submit">
          {t('auth.reset')}
        </button>
      </form>
    </section>
  );
}
