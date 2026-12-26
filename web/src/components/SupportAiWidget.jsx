import { useEffect, useMemo, useRef, useState } from 'react';
import { CONTACT_EMAIL, CONTACT_PHONE_DISPLAY, mailtoHref, supportWhatsAppHref } from '../config/contact';
import { useLanguage } from '../i18n/LanguageContext';
import api from '../services/api';

const CHIP_KEYS = ['payments', 'booking', 'kyc', 'contact'];

function localFallback(t) {
  return t('supportAi.fallback');
}

export default function SupportAiWidget() {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const [messages, setMessages] = useState([]);
  const listRef = useRef(null);

  const chips = useMemo(
    () => CHIP_KEYS.map((key) => ({ key, label: t(`supportAi.chips.${key}`) })),
    [t]
  );

  const visibleMessages = useMemo(
    () => [{ role: 'assistant', content: t('supportAi.greeting') }, ...messages],
    [messages, t]
  );

  useEffect(() => {
    if (!open || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [visibleMessages, busy, open]);

  async function send(text) {
    const message = String(text || '').trim();
    if (!message || busy) return;
    setDraft('');
    setShowWelcome(false);
    const history = visibleMessages
      .filter((item) => item.role === 'user' || item.role === 'assistant')
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: 'user', content: message }]);
    setBusy(true);
    try {
      const res = await api.post('/support/chat', { message, language: lang, history });
      const reply = res?.data?.reply || localFallback(t);
      setMessages((current) => [...current, { role: 'assistant', content: reply }]);
    } catch {
      setMessages((current) => [...current, { role: 'assistant', content: localFallback(t) }]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    send(draft);
  }

  return (
    <div className="support-ai">
      {open ? (
        <section className="support-ai-panel" data-testid="support-ai-panel" aria-label={t('supportAi.title')}>
          <header className="support-ai-head">
            <div>
              <strong>{t('supportAi.title')}</strong>
              <p>{CONTACT_PHONE_DISPLAY}</p>
            </div>
            <button type="button" className="support-ai-close" onClick={() => setOpen(false)} aria-label={t('supportAi.close')}>
              ×
            </button>
          </header>
          <div className="support-ai-chips">
            {chips.map((chip) => (
              <button key={chip.key} type="button" onClick={() => send(chip.label)} disabled={busy}>
                {chip.label}
              </button>
            ))}
          </div>
          <div className="support-ai-log" ref={listRef}>
            {visibleMessages.map((item, index) => (
              <p key={`${item.role}-${index}`} className={item.role === 'user' ? 'bubble user' : 'bubble assistant'}>
                {item.content}
              </p>
            ))}
            {busy ? <p className="bubble assistant typing">{t('supportAi.typing')}</p> : null}
          </div>
          <form className="support-ai-form" onSubmit={onSubmit}>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t('supportAi.placeholder')}
              maxLength={1000}
              aria-label={t('supportAi.placeholder')}
            />
            <button className="btn small" type="submit" disabled={busy || !draft.trim()}>
              {t('supportAi.send')}
            </button>
          </form>
          <footer className="support-ai-foot">
            <a href={supportWhatsAppHref(lang)} target="_blank" rel="noreferrer" data-testid="support-ai-whatsapp">
              {t('supportAi.whatsapp')}
            </a>
            <a href={mailtoHref('SMOOTH support')}>{CONTACT_EMAIL}</a>
          </footer>
        </section>
      ) : null}
      {showWelcome && !open ? <p className="support-ai-welcome">{t('supportAi.greeting')}</p> : null}
      <button
        type="button"
        className="support-ai-fab"
        data-testid="support-ai-toggle"
        aria-expanded={open}
        aria-label={open ? t('supportAi.close') : t('supportAi.open')}
        onClick={() => {
          setOpen((value) => !value);
          setShowWelcome(false);
        }}
      >
        {open ? '×' : 'AI'}
      </button>
    </div>
  );
}
