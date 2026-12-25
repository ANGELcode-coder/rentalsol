import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/Ui';
import { useLanguage } from '../i18n/LanguageContext';
import api, { apiErrorMessage } from '../services/api';
import WhatsAppButton from '../components/WhatsAppButton';
import { formatFcfa, telLink } from '../utils/format';
import { whatsappHref } from '../utils/whatsapp';

export default function PropertyDetailPage() {
  const { id } = useParams();
  const { t, lang } = useLanguage();
  const [listing, setListing] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState('');
  const [contact, setContact] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [detail, reviewRes] = await Promise.all([
        api.get(`/listings/${id}`),
        api.get(`/reviews/target/listing/${id}`)
      ]);
      setListing(detail.data.listing);
      setReviews(reviewRes.data.reviews || []);
      setSummary(reviewRes.data.summary || null);
    } catch (err) {
      setError(apiErrorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get(`/listings/${id}`), api.get(`/reviews/target/listing/${id}`)])
      .then(([detail, reviewRes]) => {
        if (cancelled) return;
        setListing(detail.data.listing);
        setReviews(reviewRes.data.reviews || []);
        setSummary(reviewRes.data.summary || null);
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

  async function sendEnquiry(channel) {
    setFeedback('');
    try {
      const res = await api.post(`/listings/${id}/enquiry`, {
        channel,
        message,
        phone: listing?.ownerId?.phone,
        whatsappNumber: listing?.ownerId?.whatsappNumber || listing?.ownerId?.phone
      });
      setContact(res.data.contactInfo);
      setFeedback(t('property.enquirySent'));
    } catch (err) {
      setFeedback(apiErrorMessage(err, t('common.error')));
    }
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!listing) return <EmptyState />;

  const owner = listing.ownerId || {};
  const phone = contact?.phone || owner.phone;
  const whatsapp = contact?.whatsapp || owner.whatsappNumber || owner.phone;
  const photos = listing.photos?.length ? listing.photos : ['https://placehold.co/800x600/1b4d3e/f5f2ec?text=SMOOTH'];

  return (
    <>
      <p>
        <Link to="/properties">{t('common.back')}</Link>
      </p>
      <PageHeader title={listing.title} subtitle={`${listing.neighbourhood || ''} ${listing.city}`.trim()} />
      <p className="price">{formatFcfa(listing.price, lang)}</p>
      <p className="meta">
        {listing.viewCount || 0} {t('common.views')}
        {summary?.averageRating ? ` · ${t('common.rating')} ${summary.averageRating}` : ''}
      </p>
      <section className="section">
        <h2>{t('property.gallery')}</h2>
        <div className="gallery">
          {photos.map((photo) => (
            <img key={photo} src={photo} alt={listing.title} loading="lazy" />
          ))}
        </div>
      </section>
      <section className="section card card-body">
        <h2>{t('property.specs')}</h2>
        <p>{listing.description}</p>
        <p className="meta">
          {t('property.bedrooms')}: {listing.bedrooms || 0} · {t('property.baths')}: {listing.bathrooms || 0}
          {listing.size ? ` · ${t('property.size')}: ${listing.size} m²` : ''}
        </p>
        {listing.amenities?.length ? (
          <p>
            {t('property.amenities')}: {listing.amenities.join(', ')}
          </p>
        ) : null}
        <p>
          {t('property.owner')}: {owner.name || 'SMOOTH'}
        </p>
        <div className="row">
          <a
            className="btn"
            href={whatsappHref(whatsapp, lang, 'enquiry', { title: listing.title })}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              sendEnquiry('whatsapp');
            }}
          >
            {t('property.whatsapp')}
          </a>
          <a
            className="btn secondary"
            href={telLink(phone)}
            onClick={() => {
              sendEnquiry('phone');
            }}
          >
            {t('property.call')}
          </a>
        </div>
      </section>
      <section className="section card card-body stack">
        <h2>{t('property.enquire')}</h2>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('property.enquiryMessage')} />
        <button className="btn" type="button" onClick={() => sendEnquiry('form')}>
          {t('property.enquire')}
        </button>
        {feedback ? <p>{feedback}</p> : null}
        <WhatsAppButton phone={whatsapp} kind="enquiry" vars={{ title: listing.title }} className="btn secondary">
          {t('whatsapp.enquiry')}
        </WhatsAppButton>
      </section>
      <section className="section">
        <h2>{t('property.reviews')}</h2>
        {reviews.length ? (
          <div className="table-list">
            {reviews.map((review) => (
              <article key={review._id} className="card card-body">
                <strong>{review.userId?.name || 'SMOOTH'}</strong>
                <p className="meta">
                  {t('common.rating')}: {review.rating}
                </p>
                <p>{review.comment}</p>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState message={t('property.noReviews')} />
        )}
      </section>
    </>
  );
}
