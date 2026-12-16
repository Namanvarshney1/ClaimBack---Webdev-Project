const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let accessToken = null;
let activeBusinessId = null;
let refreshPromise = null;

export function setAuthTokens({ token = null, businessId = null } = {}) {
  accessToken = token;
  activeBusinessId = businessId;
}

export function setActiveBusinessHeader(businessId = null) {
  activeBusinessId = businessId;
}

export function getAccessToken() {
  return accessToken;
}

export class ApiError extends Error {
  constructor(message, status = 500, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success) {
          accessToken = null;
          throw new ApiError(body?.message || 'Session expired', res.status, body?.errors || []);
        }
        accessToken = body.data.accessToken;
        return body.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest(path, options = {}, { retryOnUnauthorized = true } = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  if (activeBusinessId) {
    headers['X-Business-Id'] = activeBusinessId;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retryOnUnauthorized && !path.startsWith('/auth/')) {
    try {
      await refreshAccessToken();
      return apiRequest(path, options, { retryOnUnauthorized: false });
    } catch (refreshErr) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cb:session-expired'));
      }
      throw refreshErr;
    }
  }

  if (response.status === 204) {
    return { success: true, data: null };
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    throw new ApiError(
      payload?.message || 'An unexpected error occurred',
      response.status,
      payload?.errors || []
    );
  }

  return payload;
}

export async function apiFetchBlob(path, { retryOnUnauthorized = true } = {}) {
  const headers = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (activeBusinessId) headers['X-Business-Id'] = activeBusinessId;

  const response = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retryOnUnauthorized) {
    try {
      await refreshAccessToken();
      return apiFetchBlob(path, { retryOnUnauthorized: false });
    } catch (refreshErr) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cb:session-expired'));
      }
      throw refreshErr;
    }
  }

  if (!response.ok) {
    const errPayload = await response.json().catch(() => null);
    throw new ApiError(
      errPayload?.message || 'Unable to access file',
      response.status,
      errPayload?.errors || []
    );
  }

  return {
    blob: await response.blob(),
    mimeType: response.headers.get('Content-Type') || 'application/octet-stream',
  };
}

export { refreshAccessToken };
