import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState, LoadingState, PageHeader } from '../components/Ui';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';
import { formatFcfa } from '../utils/format';
import { formatCameroonPhoneInput } from '../utils/phone';

export default function PaymentReceiptPage() {
  const { ref } = useParams();
  const { t, lang } = useLanguage();
  const [payment, setPayment] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/payments/${ref}`);
      setPayment(res.data.payment);
      if (['completed', 'success'].includes(res.data.payment.status)) {
        const receiptRes = await api.get(`/payments/${ref}/receipt`);
        setReceipt(receiptRes.data.receipt);
      }
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function refresh(silent) {
      try {
        const res = await api.get(`/payments/${ref}`);
        if (cancelled) return;
        setPayment(res.data.payment);
        if (['completed', 'success'].includes(res.data.payment.status)) {
          const receiptRes = await api.get(`/payments/${ref}/receipt`);
          if (!cancelled) setReceipt(receiptRes.data.receipt);
        }
      } catch (err) {
        if (!cancelled && !silent) setError(apiErrorMessage(err, t('common.error')));
      } finally {
        if (!cancelled && !silent) setLoading(false);
      }
    }

    refresh(false);
    const timer = setInterval(() => refresh(true), 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [ref, t]);

  async function sandboxConfirm() {
    setBusy(true);
    try {
      await api.post('/payments/confirm', { paymentRef: ref });
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState />;
  if (error && !payment) return <ErrorState message={error} onRetry={load} />;
  if (!payment) return null;

  if (receipt) {
    return (
      <>
        <PageHeader title={t('pay.receiptTitle')} />
        <section className="card card-body checkout-card">
          <p className="price">{formatFcfa(receipt.amount, lang)}</p>
          <dl className="receipt-grid">
            <div>
              <dt>{t('pay.reference')}</dt>
              <dd>{receipt.ref}</dd>
            </div>
            <div>
              <dt>{t('pay.provider')}</dt>
              <dd>{t(`pay.providers.${receipt.provider}`) || receipt.provider}</dd>
            </div>
            <div>
              <dt>{t('pay.phoneShort')}</dt>
              <dd>{formatCameroonPhoneInput(receipt.phone) || receipt.phone}</dd>
            </div>
            <div>
              <dt>{t('pay.transaction')}</dt>
              <dd>{receipt.transactionId || '-'}</dd>
            </div>
          </dl>
          <p className="notice">{t('pay.receiptThanks')}</p>
          <Link to="/dashboard">{t('nav.dashboard')}</Link>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('pay.title')} subtitle={t('pay.pendingHint')} />
      <section className="card card-body checkout-card stack">
        <p className="price">{formatFcfa(payment.amount, lang)}</p>
        <p>
          {t('pay.reference')}: <strong>{payment.ref}</strong>
        </p>
        <p className="meta">
          {t('common.status')}: {payment.status}
        </p>
        {payment.gatewayResponse?.simulated ? (
          <button className="btn gold" type="button" onClick={sandboxConfirm} disabled={busy}>
            {t('pay.sandboxConfirm')}
          </button>
        ) : null}
        {error ? <p className="hint">{error}</p> : null}
      </section>
    </>
  );
}
