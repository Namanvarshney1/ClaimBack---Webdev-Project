import { apiRequest } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const warrantiesApi = {
  listPolicies(params = {}) {
    return apiRequest(`/warranties/policies${toQueryString(params)}`);
  },

  getPolicyById(id) {
    return apiRequest(`/warranties/policies/${id}`);
  },

  createPolicy(payload) {
    return apiRequest('/warranties/policies', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updatePolicy(id, payload) {
    return apiRequest(`/warranties/policies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updatePolicyStatus(id, status) {
    return apiRequest(`/warranties/policies/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  checkEligibility(payload) {
    return apiRequest('/warranties/check-eligibility', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
