import { apiFetchBlob } from './client';

function toQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export const exportsApi = {
  async downloadCsv(resource, params = {}) {
    const { blob } = await apiFetchBlob(
      `/exports/${encodeURIComponent(resource)}${toQueryString(params)}`
    );
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `claimback-${resource}-${stamp}.csv`;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { filename };
  },
};
