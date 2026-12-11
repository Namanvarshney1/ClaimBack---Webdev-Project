import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const productsApi = {
  list(params = {}) {
    return apiRequest(`/products${toQueryString(params)}`);
  },

  search(params = {}) {
    return apiRequest(`/products/search${toQueryString(params)}`);
  },

  getById(id) {
    return apiRequest(`/products/${id}`);
  },

  getAuthorizedRetailers(id) {
    return apiRequest(`/products/${id}/authorized-retailers`);
  },

  create(payload) {
    return apiRequest('/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(id, payload) {
    return apiRequest(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateStatus(id, status) {
    return apiRequest(`/products/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};
