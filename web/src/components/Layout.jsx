import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import api from '../services/api';
import { supportWhatsAppHref } from '../config/contact';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_WHATSAPP, mailtoLink, telLink } from '../utils/format';
import { whatsappHref } from '../utils/whatsapp';
import ContactCta from './ContactCta';
import PendingBanner from './PendingBanner';
import SupportAiWidget from './SupportAiWidget';

export default function Layout() {
  const { t, lang, setLang } = useLanguage();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    api
      .get('/notifications/unread-count')
      .then((res) => {
        if (!cancelled) setUnread(res.data.count || 0);
      })
      .catch(() => {
        if (!cancelled) setUnread(0);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  function handleLogout() {
    logout();
    setOpen(false);
    navigate('/');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" onClick={() => setOpen(false)}>
            <span className="brand-mark">S</span>
            <span>{t('brand')}</span>
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? t('nav.close') : t('nav.menu')}
          </button>
          <nav className={open ? 'nav open' : 'nav'}>
            <NavLink to="/properties" onClick={() => setOpen(false)}>
              {t('nav.property')}
            </NavLink>
            <NavLink to="/services" onClick={() => setOpen(false)}>
              {t('nav.services')}
            </NavLink>
            <NavLink to="/concierge" onClick={() => setOpen(false)}>
              {t('nav.concierge')}
            </NavLink>
            <NavLink to="/jobs" onClick={() => setOpen(false)}>
              {t('nav.jobs')}
            </NavLink>
            <div className="lang-switch" role="group" aria-label={t('nav.language')}>
              <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
                EN
              </button>
              <button type="button" className={lang === 'fr' ? 'active' : ''} onClick={() => setLang('fr')}>
                FR
              </button>
            </div>
            {user ? (
              <>
                <Link to="/dashboard?tab=notifications" className="bell" onClick={() => setOpen(false)}>
                  {t('nav.notifications')}
                  {user && unread > 0 ? <span className="bell-count">{unread}</span> : null}
                </Link>
                <Link to="/dashboard" onClick={() => setOpen(false)}>
                  {t('nav.dashboard')}
                </Link>
                <button type="button" className="linkish" onClick={handleLogout}>
                  {t('nav.logout')}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)}>
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn small" onClick={() => setOpen(false)}>
                  {t('nav.register')}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <PendingBanner />
      <main className="page">
        <Outlet />
      </main>
      <footer className="footer">
        <div>
          <strong>{t('brand')}</strong>
          <p>{t('slogan')}</p>
          <p>{t('footer.cities')}</p>
        </div>
        <div>
          <strong>{t('footer.support')}</strong>
          <p>
            <a href={supportWhatsAppHref(lang)} target="_blank" rel="noreferrer">
              {t('footer.whatsapp')} {SUPPORT_PHONE}
            </a>
          </p>
          <p>
            <a href={telLink(SUPPORT_PHONE)}>
              {t('footer.phone')} {SUPPORT_PHONE}
            </a>
          </p>
          <p>
            <a href={mailtoLink(SUPPORT_EMAIL)}>
              {t('footer.email')} {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
        <ContactCta compact />
        <p className="fineprint">{t('footer.rights')}</p>
      </footer>
      <a className="wa-fab" href={whatsappHref(SUPPORT_WHATSAPP, lang, 'support')} target="_blank" rel="noreferrer">
        WhatsApp
      </a>
      <SupportAiWidget />
    </div>
  );
}
