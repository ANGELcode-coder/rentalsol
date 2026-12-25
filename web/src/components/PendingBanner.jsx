import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { apiErrorMessage, uploadFile } from '../services/api';

export default function PendingBanner() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || user.status !== 'pending') return null;

  async function onFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      await uploadFile(file, 'kyc');
      setMessage(t('pending.uploaded'));
    } catch (err) {
      setMessage(apiErrorMessage(err, t('common.error')));
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }

  return (
    <section className="pending-banner">
      <div>
        <strong>{t('pending.title')}</strong>
        <p>{t('pending.body')}</p>
        {message ? <p className="hint">{message}</p> : null}
      </div>
      <label className="btn secondary">
        {busy ? t('common.loading') : t('pending.upload')}
        <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.heic" onChange={onFile} hidden disabled={busy} />
      </label>
    </section>
  );
}
