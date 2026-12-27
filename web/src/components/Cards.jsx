import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';
import { formatFcfa, labelize } from '../utils/format';

const PLACEHOLDER = 'https://placehold.co/800x600/1b4d3e/f5f2ec?text=SMOOTH';

export function ListingCard({ listing }) {
  const { lang, t } = useLanguage();
  const photo = listing.photos?.[0] || PLACEHOLDER;
  return (
    <article className="card">
      <Link to={`/properties/${listing._id}`}>
        <img src={photo} alt={listing.title} loading="lazy" />
      </Link>
      <div className="card-body">
        <div className="row">
          {listing.verified ? <span className="badge verified">{t('common.verified')}</span> : null}
          <span className="badge">{t(`property.types.${listing.status}`)}</span>
        </div>
        <h3>
          <Link to={`/properties/${listing._id}`}>{listing.title}</Link>
        </h3>
        <p className="meta">
          {listing.neighbourhood ? `${listing.neighbourhood}, ` : ''}
          {listing.city}
        </p>
        <p className="price">{formatFcfa(listing.price, lang)}</p>
      </div>
    </article>
  );
}

export function ProviderCard({ provider }) {
  const { lang, t } = useLanguage();
  const name = provider.userId?.name || labelize(provider.type);
  return (
    <article className="card">
      <div className="card-body">
        <div className="row">
          {provider.verified ? <span className="badge verified">{t('common.verified')}</span> : null}
          <span className="badge">{labelize(provider.type)}</span>
        </div>
        <h3>
          <Link to={`/services/${provider._id}`}>{name}</Link>
        </h3>
        <p className="meta">{(provider.serviceAreas || []).join(', ')}</p>
        <p>{provider.bio}</p>
        <p className="meta">
          {t('common.rating')}: {provider.rating || 0} · {provider.experienceYears || 0} {t('services.experience')}
        </p>
        {provider.rateXaf || provider.pricing?.hourly ? (
          <p className="price">{formatFcfa(provider.rateXaf || provider.pricing.hourly, lang)}</p>
        ) : null}
      </div>
    </article>
  );
}

export function JobCard({ job }) {
  const { t } = useLanguage();
  return (
    <article className="card">
      <div className="card-body">
        <div className="row">
          {job.featured ? <span className="badge verified">{t('common.verified')}</span> : null}
          <span className="badge">{labelize(job.category)}</span>
        </div>
        <h3>
          <Link to={`/jobs/${job._id}`}>{job.title}</Link>
        </h3>
        <p className="meta">
          {job.location}
          {job.city ? ` · ${job.city}` : ''}
        </p>
        {job.salary ? <p className="price">{job.salary}</p> : null}
      </div>
    </article>
  );
}
