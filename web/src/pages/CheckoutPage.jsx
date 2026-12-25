import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import MobileMoneyCheckout from '../components/MobileMoneyCheckout';
import { PageHeader } from '../components/Ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';

export default function CheckoutPage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const amount = Number(params.get('amount') || 0);
  const bookingRef = params.get('bookingRef') || '';
  const conciergeRef = params.get('conciergeRef') || '';
  const description = params.get('description') || '';

  const ready = useMemo(() => amount > 0, [amount]);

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
      {ready ? (
        <MobileMoneyCheckout
          amount={amount}
          bookingRef={bookingRef}
          conciergeRef={conciergeRef}
          description={description}
          defaultPhone={user.phone}
        />
      ) : (
        <p className="notice">{t('pay.missingAmount')}</p>
      )}
    </>
  );
}
