import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const claimsApi = {
  submit(payload) {
    return apiRequest('/claims', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listMyClaims(params = {}) {
    return apiRequest(`/claims/my-claims${toQueryString(params)}`);
  },

  listClaims(params = {}) {
    return apiRequest(`/claims${toQueryString(params)}`);
  },

  getById(id) {
    return apiRequest(`/claims/${encodeURIComponent(id)}`);
  },

  updateStatus(id, payload) {
    return apiRequest(`/claims/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  review(id, payload) {
    return apiRequest(`/claims/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  requestInformation(id, payload) {
    return apiRequest(`/claims/${encodeURIComponent(id)}/request-information`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  respond(id, payload) {
    return apiRequest(`/claims/${encodeURIComponent(id)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  cancel(id, payload) {
    return apiRequest(`/claims/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getActivities(id) {
    return apiRequest(`/claims/${encodeURIComponent(id)}/activities`);
  },

  assignServiceCenter(claimId, payload) {
    return apiRequest(`/claims/${encodeURIComponent(claimId)}/assign-service-center`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
