import axios from 'axios';
import { getStoredLanguage } from '../i18n/storage';

const api = axios.create({
  baseURL: '/api/v1'
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['Accept-Language'] = getStoredLanguage();
  return config;
});

api.interceptors.response.use(
  (res) => res.data,
  (err) => Promise.reject(err.response?.data || err)
);

export function apiErrorMessage(err, fallback) {
  return err?.error?.message || err?.message || fallback;
}

export async function uploadFile(file, purpose) {
  const form = new FormData();
  form.append('file', file);
  if (purpose) form.append('purpose', purpose);
  return api.post('/uploads', form);
}

export function uploadPathFromUrl(url) {
  if (!url) return '';
  const match = String(url).match(/\/uploads\/([a-f0-9]{24})/i);
  if (match) return `/uploads/${match[1]}`;
  if (/^[a-f0-9]{24}$/i.test(url)) return `/uploads/${url}`;
  return url;
}

export async function fetchPrivateBlobUrl(url) {
  const token = localStorage.getItem('token');
  const path = uploadPathFromUrl(url);
  const response = await axios.get(`/api/v1${path.startsWith('/') ? path : `/${path}`}`, {
    responseType: 'blob',
    headers: {
      Authorization: token ? `Bearer ${token}` : undefined,
      'Accept-Language': getStoredLanguage()
    }
  });
  return URL.createObjectURL(response.data);
}

export async function downloadPrivateFile(url, filename) {
  const token = localStorage.getItem('token');
  const path = uploadPathFromUrl(url);
  const response = await axios.get(`/api/v1${path.startsWith('/') ? path : `/${path}`}`, {
    responseType: 'blob',
    headers: {
      Authorization: token ? `Bearer ${token}` : undefined,
      'Accept-Language': getStoredLanguage()
    }
  });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename || 'smooth-file';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}

export default api;
