import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const notificationsApi = {
  list(params = {}) {
    return apiRequest(`/notifications${toQueryString(params)}`);
  },

  getUnreadCount() {
    return apiRequest('/notifications/unread-count');
  },

  markRead(id) {
    return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllRead() {
    return apiRequest('/notifications/read-all', {
      method: 'PATCH',
    });
  },

  getPreferences() {
    return apiRequest('/notifications/preferences');
  },

  updatePreferences(payload) {
    return apiRequest('/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
