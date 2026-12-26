import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import MobileMoneyCheckout from '../components/MobileMoneyCheckout';
import { PageHeader } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';

export default function CheckoutPage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const queryAmount = Number(params.get('amount') || 0);
  const bookingRef = params.get('bookingRef') || '';
  const conciergeRef = params.get('conciergeRef') || '';
  const description = params.get('description') || '';
  const linked = Boolean(bookingRef || conciergeRef);
  const linkedKey = `${bookingRef}|${conciergeRef}`;

  const [resolved, setResolved] = useState({ key: '', amount: 0, error: '', awaitingQuote: false });

  useEffect(() => {
    if (!user || !linked) return undefined;

    let cancelled = false;

    async function loadAuthoritativeAmount() {
      try {
        if (bookingRef) {
          const res = await api.get(`/bookings/${encodeURIComponent(bookingRef)}`);
          if (!cancelled) {
            setResolved({
              key: linkedKey,
              amount: Number(res.data.booking?.price || 0),
              error: '',
              awaitingQuote: false
            });
          }
          return;
        }
        const res = await api.get(`/concierge/${encodeURIComponent(conciergeRef)}`);
        if (!cancelled) {
          const cost = Number(res.data.request?.cost || 0);
          const awaitingQuote = cost <= 0 || res.data.request?.quoteStatus === 'pending_quote';
          setResolved({
            key: linkedKey,
            amount: cost,
            error: '',
            awaitingQuote
          });
        }
      } catch (err) {
        if (!cancelled) {
          setResolved({
            key: linkedKey,
            amount: 0,
            awaitingQuote: false,
            error: apiErrorMessage(err, t('common.error'))
          });
        }
      }
    }

    loadAuthoritativeAmount();
    return () => {
      cancelled = true;
    };
  }, [user, linked, bookingRef, conciergeRef, linkedKey, t]);

  const loading = Boolean(user && linked && resolved.key !== linkedKey);
  const error = linked ? resolved.error : '';
  const amount = linked ? Number(resolved.key === linkedKey ? resolved.amount : 0) : queryAmount;
  const awaitingQuote = Boolean(linked && resolved.key === linkedKey && resolved.awaitingQuote);
  const ready = useMemo(() => amount > 0 && !awaitingQuote, [amount, awaitingQuote]);

  if (!user) {
    return (
      <>
        <PageHeader title={t('pay.title')} />
        <p className="notice">
          {t('pay.loginHint')} <Link to="/login">{t('nav.login')}</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('pay.title')} subtitle={t('pay.subtitle')} />
      {loading ? <p className="notice">{t('common.loading')}</p> : null}
      {!loading && error ? <p className="notice">{error}</p> : null}
      {!loading && !error && ready ? (
        <MobileMoneyCheckout
          amount={amount}
          bookingRef={bookingRef}
          conciergeRef={conciergeRef}
          description={description}
          defaultPhone={user.phone}
        />
      ) : null}
      {!loading && !error && awaitingQuote ? <p className="notice">{t('pay.awaitingQuote')}</p> : null}
      {!loading && !error && !ready && !awaitingQuote ? <p className="notice">{t('pay.missingAmount')}</p> : null}
    </>
  );
}
