import { apiFetchBlob, apiRequest } from './client';

export const filesApi = {
  uploadInvoice(file) {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest('/files/invoices', {
      method: 'POST',
      body: formData,
    });
  },

  uploadClaimEvidence(file) {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest('/files/claim-evidence', {
      method: 'POST',
      body: formData,
    });
  },

  downloadInvoiceBlob(fileId) {
    return apiFetchBlob(`/files/${encodeURIComponent(fileId)}`);
  },

  deleteFile(fileId) {
    return apiRequest(`/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    });
  },
};
