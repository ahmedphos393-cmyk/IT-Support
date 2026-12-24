const STORAGE_KEY = 'itsm_api_base';

function normalize(value) {
  return (value || '').trim().replace(/\/+$/, '');
}

export function getApiBase() {
  // ?api=https://... overrides the compiled/deployed backend for quick recovery
  // when a temporary Cloudflare tunnel URL changes.
  try {
    const queryBase = new URLSearchParams(window.location.search).get('api');
    if (queryBase) {
      const normalized = normalize(queryBase);
      localStorage.setItem(STORAGE_KEY, normalized);
      return normalized;
    }
  } catch { /* ignore */ }

  try {
    const stored = normalize(localStorage.getItem(STORAGE_KEY));
    if (stored) return stored;
  } catch { /* ignore */ }

  return normalize(window.ITSM_CONFIG?.API_BASE);
}

export function setApiBase(value) {
  const normalized = normalize(value);
  if (normalized) localStorage.setItem(STORAGE_KEY, normalized);
  else localStorage.removeItem(STORAGE_KEY);
}

export const API_BASE = getApiBase();
export const assetUrl = (path) => `${API_BASE}${path.startsWith('/') ? path : '/' + path}`;
