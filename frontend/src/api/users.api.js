import { apiRequest } from './client';

export const usersApi = {
  getMyProfile() {
    return apiRequest('/users/me');
  },

  updateMyProfile(payload) {
    return apiRequest('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  listUsers(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
    });
    const qs = query.toString();
    return apiRequest(`/users${qs ? `?${qs}` : ''}`);
  },

  updateUserStatus(id, accountStatus) {
    return apiRequest(`/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus }),
    });
  },
};
