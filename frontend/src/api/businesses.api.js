import { apiRequest } from './client';

export const businessesApi = {
  list(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
    });
    const qs = query.toString();
    return apiRequest(`/businesses${qs ? `?${qs}` : ''}`);
  },

  create(payload) {
    return apiRequest('/businesses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getById(id) {
    return apiRequest(`/businesses/${id}`);
  },

  update(id, payload) {
    return apiRequest(`/businesses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateStatus(id, status) {
    return apiRequest(`/businesses/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  listMembers(businessId) {
    return apiRequest(`/businesses/${businessId}/members`);
  },

  listInvitations(businessId) {
    return apiRequest(`/businesses/${businessId}/invitations`);
  },

  createInvitation(businessId, payload) {
    return apiRequest(`/businesses/${businessId}/invitations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  acceptInvitation(token) {
    return apiRequest('/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  updateMembership(membershipId, payload) {
    return apiRequest(`/memberships/${membershipId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  revokeMembership(membershipId) {
    return apiRequest(`/memberships/${membershipId}`, {
      method: 'DELETE',
    });
  },

  listRelationships(businessId) {
    return apiRequest(`/businesses/${businessId}/relationships`);
  },

  createRelationship(businessId, payload) {
    return apiRequest(`/businesses/${businessId}/relationships`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRelationshipStatus(relationshipId, status) {
    return apiRequest(`/relationships/${relationshipId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};
