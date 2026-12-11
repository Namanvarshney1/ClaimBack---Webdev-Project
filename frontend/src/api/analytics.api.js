import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const analyticsApi = {
  getOverview(params = {}) {
    return apiRequest(`/analytics/overview${toQueryString(params)}`);
  },

  getTrends(params = {}) {
    return apiRequest(`/analytics/trends${toQueryString(params)}`);
  },

  getClaims(params = {}) {
    return apiRequest(`/analytics/claims${toQueryString(params)}`);
  },

  getRegistrations(params = {}) {
    return apiRequest(`/analytics/registrations${toQueryString(params)}`);
  },

  getServices(params = {}) {
    return apiRequest(`/analytics/services${toQueryString(params)}`);
  },

  getBusinesses(params = {}) {
    return apiRequest(`/analytics/businesses${toQueryString(params)}`);
  },
};
