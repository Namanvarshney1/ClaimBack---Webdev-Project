import { apiRequest } from './client';

export const jobsApi = {
  list() {
    return apiRequest('/admin/scheduled-jobs');
  },

  getById(id) {
    return apiRequest(`/admin/scheduled-jobs/${encodeURIComponent(id)}`);
  },

  runNow(id, payload = {}) {
    return apiRequest(`/admin/scheduled-jobs/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateConfig(id, payload) {
    return apiRequest(`/admin/scheduled-jobs/${encodeURIComponent(id)}/config`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
