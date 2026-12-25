import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';
import { formatFcfa } from '../utils/format';
import { detectCameroonOperator, formatCameroonPhoneInput, isValidCameroonMobile } from '../utils/phone';

function displayPhone(phone) {
  return formatCameroonPhoneInput(phone) || phone;
}

const POLL_MS = 2500;

export default function MobileMoneyCheckout({
  amount,
  bookingRef,
  conciergeRef,
  description,
  defaultPhone = '',
  onPaid
}) {
  const { t, lang } = useLanguage();
  const [phone, setPhone] = useState(() => displayPhone(defaultPhone));
  const [provider, setProvider] = useState(() => detectCameroonOperator(defaultPhone) || 'mtn_momo');
  const [useCampay, setUseCampay] = useState(false);
  const [payment, setPayment] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const detected = useMemo(() => detectCameroonOperator(phone), [phone]);

  useEffect(() => {
    if (!payment || ['completed', 'success', 'failed', 'expired'].includes(payment.status)) return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await api.get(`/payments/${payment.ref}`);
        setPayment(res.data.payment);
      } catch {
        // Keep polling; transient errors should not cancel checkout.
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [payment]);

  useEffect(() => {
    if (!payment || !['completed', 'success'].includes(payment.status)) return;
    api
      .get(`/payments/${payment.ref}/receipt`)
      .then((res) => {
        setReceipt(res.data.receipt);
        onPaid?.(res.data.receipt);
      })
      .catch(() => {});
  }, [payment, onPaid]);

  async function startPayment(event) {
    event.preventDefault();
    setError('');
    if (!isValidCameroonMobile(phone)) {
      setError(t('pay.invalidPhone'));
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/payments/initiate', {
        provider: useCampay ? 'campay' : provider,
        amount: Number(amount),
        phone: formatCameroonPhoneInput(phone),
        bookingRef,
        conciergeRef,
        description
      });
      setPayment(res.data.payment);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setBusy(false);
    }
  }

  async function sandboxConfirm() {
    if (!payment) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/payments/confirm', { paymentRef: payment.ref });
      setPayment(res.data.payment);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setBusy(false);
    }
  }

  if (receipt) {
    return (
      <section className="card card-body checkout-card">
        <h2>{t('pay.receiptTitle')}</h2>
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
            <dd>{displayPhone(receipt.phone)}</dd>
          </div>
          <div>
            <dt>{t('pay.transaction')}</dt>
            <dd>{receipt.transactionId || '-'}</dd>
          </div>
        </dl>
        <p className="notice">{t('pay.receiptThanks')}</p>
      </section>
    );
  }

  return (
    <section className="card card-body checkout-card">
      <p className="price">{formatFcfa(amount, lang)}</p>
      {!payment ? (
        <form className="stack" onSubmit={startPayment}>
          <label>
            {t('pay.phone')}
            <input
              value={phone}
              onChange={(e) => {
                const next = e.target.value;
                setPhone(next);
                const operator = detectCameroonOperator(next);
                if (operator && !useCampay) setProvider(operator);
              }}
              placeholder="+237 6XX XXX XXX"
              inputMode="tel"
              required
            />
          </label>
          <p className="hint">
            {detected ? t(`pay.detected.${detected}`) : t('pay.detectHint')}
          </p>
          <div className="provider-pills">
            {['mtn_momo', 'orange_money'].map((item) => (
              <button
                key={item}
                type="button"
                className={!useCampay && provider === item ? 'active' : ''}
                onClick={() => {
                  setUseCampay(false);
                  setProvider(item);
                }}
              >
                {t(`pay.providers.${item}`)}
              </button>
            ))}
          </div>
          <label className="campay-toggle">
            <input type="checkbox" checked={useCampay} onChange={(e) => setUseCampay(e.target.checked)} />
            <span>{t('pay.campay')}</span>
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? t('common.loading') : t('pay.payNow')}
          </button>
        </form>
      ) : (
        <div className="stack">
          <p className="notice">{t('pay.pendingHint')}</p>
          <p>
            {t('pay.reference')}: <strong>{payment.ref}</strong>
          </p>
          <p className="meta">
            {t('common.status')}: {payment.status}
          </p>
          {payment.paymentUrl ? (
            <a className="btn" href={payment.paymentUrl} target="_blank" rel="noreferrer">
              {t('pay.openWallet')}
            </a>
          ) : null}
          {payment.gatewayResponse?.simulated ? (
            <button className="btn gold" type="button" onClick={sandboxConfirm} disabled={busy}>
              {t('pay.sandboxConfirm')}
            </button>
          ) : null}
        </div>
      )}
      {error ? <p className="hint">{error}</p> : null}
    </section>
  );
}
