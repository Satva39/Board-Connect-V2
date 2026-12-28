const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
let csrfToken = null;

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || 'The request could not be completed.');
    error.status = response.status;
    error.code = data.error;
    error.details = data.details;
    error.latestVersion = data.latestVersion;
    error.publicState = data.publicState;
    throw error;
  }
  return data;
}

export async function refreshCsrfToken() {
  const response = await fetch(`${API_BASE}/api/auth/csrf`, { credentials: 'include' });
  const data = await readJson(response);
  csrfToken = data.csrfToken;
  return csrfToken;
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!csrfToken) await refreshCsrfToken();
    headers.set('X-CSRF-Token', csrfToken);
  }
  const response = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });
  const data = await readJson(response);
  if (data.csrfToken) csrfToken = data.csrfToken;
  return data;
}

export function setCsrfToken(value) { csrfToken = value; }
export function getApiBase() { return API_BASE; }
