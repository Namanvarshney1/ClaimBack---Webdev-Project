import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const auditLogsApi = {
  list(params = {}) {
    return apiRequest(`/audit-logs${toQueryString(params)}`);
  },

  getById(id) {
    return apiRequest(`/audit-logs/${encodeURIComponent(id)}`);
  },
};
