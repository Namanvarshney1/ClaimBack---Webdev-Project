import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const registrationsApi = {
  register(payload) {
    return apiRequest('/registrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  myProducts(params = {}) {
    return apiRequest(`/registrations/my-products${toQueryString(params)}`);
  },

  list(params = {}) {
    return apiRequest(`/warranties/registrations${toQueryString(params)}`);
  },

  getById(id) {
    return apiRequest(`/registrations/${id}`);
  },

  update(id, payload) {
    return apiRequest(`/registrations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  verify(id, payload) {
    return apiRequest(`/registrations/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  requestCorrection(id, payload) {
    return apiRequest(`/registrations/${id}/correction-request`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getWarrantyCard(id) {
    return apiRequest(`/registrations/${id}/warranty-card`);
  },

  verifyPublicToken(token) {
    return apiRequest(`/public/warranty/${encodeURIComponent(token)}`, {}, { retryOnUnauthorized: false });
  },
};
