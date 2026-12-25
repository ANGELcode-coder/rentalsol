import { useLanguage } from '../i18n/LanguageContext';

export function LoadingState() {
  const { t } = useLanguage();
  return <p className="state-box">{t('common.loading')}</p>;
}

export function EmptyState({ message }) {
  const { t } = useLanguage();
  return <p className="state-box">{message || t('common.empty')}</p>;
}

export function ErrorState({ message, onRetry }) {
  const { t } = useLanguage();
  return (
    <div className="state-box error">
      <p>{message || t('common.error')}</p>
      {onRetry ? (
        <button type="button" className="btn secondary" onClick={onRetry}>
          {t('common.retry')}
        </button>
      ) : null}
    </div>
  );
}

export function StatusBadge({ status }) {
  const { t } = useLanguage();
  const label = t(`status.${status}`) === `status.${status}` ? status : t(`status.${status}`);
  return <span className={`badge status-${status || 'pending'}`}>{label}</span>;
}

export function PageHeader({ title, subtitle }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {subtitle ? <p>{subtitle}</p> : null}
    </header>
  );
}
