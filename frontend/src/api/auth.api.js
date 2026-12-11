import { apiRequest } from './client';

export const authApi = {
  register(payload) {
    return apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, { retryOnUnauthorized: false });
  },

  login(payload) {
    return apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, { retryOnUnauthorized: false });
  },

  logout() {
    return apiRequest('/auth/logout', {
      method: 'POST',
    }, { retryOnUnauthorized: false });
  },

  me() {
    return apiRequest('/auth/me');
  },

  forgotPassword(payload) {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, { retryOnUnauthorized: false });
  },

  resetPassword(payload) {
    return apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, { retryOnUnauthorized: false });
  },

  changePassword(payload) {
    return apiRequest('/auth/change-password', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
