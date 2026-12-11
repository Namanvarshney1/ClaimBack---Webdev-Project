import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const serviceRequestsApi = {
  list(params = {}) {
    return apiRequest(`/service-requests${toQueryString(params)}`);
  },

  getById(id) {
    return apiRequest(`/service-requests/${encodeURIComponent(id)}`);
  },

  accept(id) {
    return apiRequest(`/service-requests/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
    });
  },

  decline(id, payload) {
    return apiRequest(`/service-requests/${encodeURIComponent(id)}/decline`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitInspection(id, payload) {
    return apiRequest(`/service-requests/${encodeURIComponent(id)}/inspection`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRepairStatus(id, payload) {
    return apiRequest(`/service-requests/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  submitFinalReport(id, payload) {
    return apiRequest(`/service-requests/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
