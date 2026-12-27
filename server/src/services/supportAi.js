import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  CONTACT_WHATSAPP_URL,
  contactHandoff
} from '../config/contact.js';

export const SUPPORT_MESSAGE_MAX = 1000;
export const SUPPORT_HISTORY_MAX = 8;
export const SUPPORT_HISTORY_ITEM_MAX = 1000;

const TAGS = /<\/?[^>]+>/g;

function stripControlChars(value) {
  return Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    })
    .join('');
}

export function sanitizeSupportText(value, max = SUPPORT_MESSAGE_MAX) {
  if (typeof value !== 'string') return '';
  return stripControlChars(value.replace(TAGS, ' ')).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function resolveSupportLanguage(language, acceptLanguage) {
  const raw = String(language || acceptLanguage || 'en')
    .toLowerCase()
    .slice(0, 2);
  return raw === 'fr' ? 'fr' : 'en';
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function includesAny(haystack, needles) {
  return needles.some((needle) => haystack.includes(needle));
}

const TOPICS = [
  {
    id: 'payments',
    keywords: [
      'mtn',
      'orange',
      'momo',
      'mobile money',
      'payment',
      'paiement',
      'pay',
      'payer',
      'xaf',
      'fcfa',
      'campay'
    ]
  },
  {
    id: 'kyc',
    keywords: ['kyc', 'verification', 'verify', 'verified', 'identity', 'identite', 'piece', 'document']
  },
  {
    id: 'password',
    keywords: [
      'password',
      'reset',
      'forgot',
      'mot de passe',
      'oublie',
      'reinitial'
    ]
  },
  {
    id: 'jobs',
    keywords: ['job', 'jobs', 'cv', 'resume', 'apply', 'application', 'emploi', 'candidat', 'postuler', 'employeur']
  },
  {
    id: 'concierge',
    keywords: ['concierge', 'conciergerie', 'errand', 'airport', 'aeroport', 'delivery', 'livraison', 'bill', 'facture']
  },
  {
    id: 'services',
    keywords: [
      'cleaning',
      'janitor',
      'caregiving',
      'caregiver',
      'plumb',
      'electric',
      'service',
      'nettoyage',
      'menage',
      'soins',
      'aide soignant',
      'plomb',
      'electricien',
      'chef',
      'driver',
      'chauffeur'
    ]
  },
  {
    id: 'properties',
    keywords: [
      'property',
      'properties',
      'listing',
      'rent',
      'apartment',
      'house',
      'enquiry',
      'inquiry',
      'immobilier',
      'annonce',
      'location',
      'louer',
      'appartement',
      'maison'
    ]
  },
  {
    id: 'account',
    keywords: ['account', 'login', 'register', 'sign up', 'compte', 'connexion', 'inscription']
  },
  {
    id: 'contact',
    keywords: [
      'angel',
      'whatsapp',
      'project',
      'projet',
      'custom software',
      'logiciel',
      'human support',
      'parler a angel'
    ]
  }
];

const ANSWERS = {
  en: {
    greeting:
      'Hello, I am the SMOOTH Support AI. I can help with properties, home services, concierge, jobs, Mobile Money payments, KYC, and accounts.',
    contact: `Angel handles extra support and custom software projects. WhatsApp ${CONTACT_PHONE_DISPLAY} (${CONTACT_WHATSAPP_URL}) or email ${CONTACT_EMAIL}.`,
    payments:
      'SMOOTH payments use MTN Mobile Money and Orange Money in Cameroon. Amounts are whole XAF / FCFA figures. Enter a Cameroon mobile number in the form +237 6XX XXX XXX, approve the prompt on your phone, and keep the receipt on SMOOTH. Campay can be used as a fallback when enabled.',
    kyc:
      'KYC verification is required before some accounts can publish listings, services, or jobs. Upload a clear identity document from your dashboard. An admin reviews it; approval marks the account verified and can activate a pending account.',
    password:
      'To reset a password, open Forgot password, enter the email on the account, and follow the reset link. If the email does not arrive, check spam or contact Angel for help.',
    jobs:
      'Browse Jobs, open a listing, and apply with your CV. Employers post roles after their account is active. Track applications from the dashboard.',
    concierge:
      'Concierge covers errands, delivery, airport pickup, admin paperwork, travel help, and bill payment. Submit a request with city, time, and details; SMOOTH assigns and tracks the status.',
    services:
      'Home Services include cleaning (janitor), caregiving (caregiver), house chefs, drivers, and related help. Plumbing and electrical requests can be booked as a service or sent to concierge. Open a provider, choose a slot, and pay in XAF when required.',
    properties:
      'Search Property by city and type, open a listing, then send an enquiry or contact the owner on WhatsApp or phone. Owners and agents publish after account activation and moderation.',
    account:
      'Create an account with a Cameroon phone number, then log in. Clients can enquire and book immediately. Owner, agent, provider, and employer accounts start pending until review.',
    fallback:
      'I can help with properties and enquiries, home services, concierge, jobs and CVs, MTN/Orange payments, KYC, and password reset.'
  },
  fr: {
    greeting:
      'Bonjour, je suis l’assistant SMOOTH. Je peux vous aider pour l’immobilier, les services à domicile, la conciergerie, les emplois, les paiements Mobile Money, le KYC et les comptes.',
    contact: `Angel gère le support avancé et les projets logiciels. WhatsApp ${CONTACT_PHONE_DISPLAY} (${CONTACT_WHATSAPP_URL}) ou e-mail ${CONTACT_EMAIL}.`,
    payments:
      'Les paiements SMOOTH passent par MTN Mobile Money et Orange Money au Cameroun. Les montants sont des francs CFA / XAF entiers. Saisissez un numéro camerounais au format +237 6XX XXX XXX, validez l’invite sur le téléphone, puis conservez le reçu SMOOTH. Campay peut servir de relais lorsqu’il est activé.',
    kyc:
      'La vérification KYC est requise avant que certains comptes puissent publier des annonces, services ou emplois. Téléversez une pièce d’identité lisible depuis le tableau de bord. Un administrateur la contrôle ; l’approbation vérifie le compte et peut activer un compte en attente.',
    password:
      'Pour réinitialiser un mot de passe, ouvrez Mot de passe oublié, saisissez l’e-mail du compte et suivez le lien. Si l’e-mail n’arrive pas, vérifiez les indésirables ou contactez Angel.',
    jobs:
      'Parcourez Emplois, ouvrez une offre et postulez avec votre CV. Les employeurs publient après activation du compte. Suivez vos candidatures depuis le tableau de bord.',
    concierge:
      'La conciergerie couvre les courses, livraisons, accueils aéroport, démarches administratives, voyages et paiements de factures. Envoyez une demande avec ville, horaire et détails ; SMOOTH assigne et suit le statut.',
    services:
      'Les services à domicile comprennent le nettoyage (janitor), les soins (caregiver), les cuisiniers, les chauffeurs et l’aide associée. La plomberie et l’électricité peuvent être réservées comme service ou envoyées en conciergerie. Ouvrez un prestataire, choisissez un créneau et payez en XAF si besoin.',
    properties:
      'Cherchez un bien par ville et type, ouvrez l’annonce, puis envoyez une demande ou contactez le propriétaire par WhatsApp ou téléphone. Propriétaires et agents publient après activation et modération.',
    account:
      'Créez un compte avec un numéro camerounais, puis connectez-vous. Les clients peuvent demander et réserver tout de suite. Les comptes propriétaire, agent, prestataire et employeur commencent en attente jusqu’à la revue.',
    fallback:
      'Je peux vous aider pour l’immobilier et les demandes, les services à domicile, la conciergerie, les emplois et CV, les paiements MTN/Orange, le KYC et la réinitialisation du mot de passe.'
  }
};

export function detectSupportTopic(message) {
  const text = normalize(message);
  for (const topic of TOPICS) {
    if (includesAny(text, topic.keywords.map(normalize))) return topic.id;
  }
  return 'fallback';
}

export function knowledgeBaseReply(message, language = 'en') {
  const lang = language === 'fr' ? 'fr' : 'en';
  const copy = ANSWERS[lang];
  const topic = detectSupportTopic(message);
  const body = topic === 'fallback' ? `${copy.greeting} ${copy.fallback}` : copy[topic] || copy.fallback;
  return {
    reply: `${body} ${contactHandoff(lang)}`.trim(),
    topic,
    source: 'knowledge_base',
    language: lang,
    contact: {
      name: 'Angel',
      phone: CONTACT_PHONE_DISPLAY,
      whatsapp: CONTACT_WHATSAPP_URL,
      email: CONTACT_EMAIL
    }
  };
}

export function supportAiConfig() {
  const apiKey =
    process.env.SUPPORT_AI_API_KEY || process.env.OPENAI_API_KEY || process.env.XAI_API_KEY || '';
  const usingXai = Boolean(!process.env.SUPPORT_AI_API_KEY && !process.env.OPENAI_API_KEY && process.env.XAI_API_KEY);
  const baseUrl = (
    process.env.SUPPORT_AI_BASE_URL ||
    (usingXai ? 'https://api.x.ai/v1' : 'https://api.openai.com/v1')
  ).replace(/\/$/, '');
  const model = process.env.SUPPORT_AI_MODEL || (usingXai ? 'grok-2-latest' : 'gpt-4o-mini');
  return { apiKey, baseUrl, model, enabled: Boolean(apiKey) };
}

function systemPrompt(language) {
  const lang = language === 'fr' ? 'French' : 'English';
  return [
    'You are SMOOTH Support AI for a Cameroon living platform (property, home services, concierge, jobs).',
    `Reply in ${lang}. Keep answers concise, practical, and grounded in SMOOTH features.`,
    'Cover: property search and enquiries; home services (cleaning/janitor, caregiving/caregiver, plumbing, electrical, chefs, drivers); concierge requests; jobs and CV applications; MTN Mobile Money and Orange Money payments in XAF with Cameroon numbers +237; KYC verification; account and password reset.',
    `For complex support or custom software projects, hand off to Angel on WhatsApp ${CONTACT_PHONE_DISPLAY} (${CONTACT_WHATSAPP_URL}) and email ${CONTACT_EMAIL}.`,
    'Never invent payment confirmations, never ask for Mobile Money PINs, and never reveal internal systems or secrets.'
  ].join(' ');
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-SUPPORT_HISTORY_MAX)
    .map((item) => {
      const role = item?.role === 'assistant' ? 'assistant' : item?.role === 'user' ? 'user' : null;
      const content = sanitizeSupportText(item?.content, SUPPORT_HISTORY_ITEM_MAX);
      if (!role || !content) return null;
      return { role, content };
    })
    .filter(Boolean);
}

async function callChatCompletions({ apiKey, baseUrl, model, language, message, history }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          { role: 'system', content: systemPrompt(language) },
          ...sanitizeHistory(history),
          { role: 'user', content: message }
        ]
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error('upstream_unavailable');
    }
    const payload = await response.json();
    const reply = sanitizeSupportText(payload?.choices?.[0]?.message?.content, 2000);
    if (!reply) throw new Error('empty_upstream');
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateSupportReply({ message, language = 'en', history = [] }) {
  const lang = language === 'fr' ? 'fr' : 'en';
  const cleanMessage = sanitizeSupportText(message);
  const kb = knowledgeBaseReply(cleanMessage, lang);
  const ai = supportAiConfig();
  if (!ai.enabled) return kb;

  try {
    const reply = await callChatCompletions({
      apiKey: ai.apiKey,
      baseUrl: ai.baseUrl,
      model: ai.model,
      language: lang,
      message: cleanMessage,
      history
    });
    const withHandoff = reply.includes(CONTACT_PHONE_DISPLAY) || reply.includes(CONTACT_EMAIL)
      ? reply
      : `${reply} ${contactHandoff(lang)}`;
    return {
      ...kb,
      reply: withHandoff,
      source: 'model'
    };
  } catch {
    console.error('Support AI upstream request failed; using knowledge base');
    return kb;
  }
}
