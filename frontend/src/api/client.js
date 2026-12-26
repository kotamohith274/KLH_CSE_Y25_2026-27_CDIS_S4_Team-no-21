const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      message = errJson.detail || errJson.message || message;
    } catch {
      const text = await res.text();
      if (text) message = text;
    }
    throw new Error(message);
  }
  return res.json();
}

function buildQuery(params) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const api = {
  getHealth: () => request('/api/health'),
  getProviders: () => request('/api/playground/providers'),
  runPrompt: (payload) =>
    request('/api/playground/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAnalyticsSummary: (params) => request(`/api/analytics/summary${buildQuery(params)}`),
  getLogs: (params) => request(`/api/logs${buildQuery(params)}`),
  getLogDetail: (requestId) => request(`/api/logs/${encodeURIComponent(requestId)}`),
  exportLogsUrl: (format, params) =>
    `${API_BASE}/api/logs/export${buildQuery({ format, ...(params || {}) })}`,
  exportLogsToS3: (params) =>
    request(`/api/logs/export-s3${buildQuery(params)}`, { method: 'POST' }),
  getSettings: () => request('/api/settings'),
  updateMonitoringSettings: (payload) =>
    request('/api/settings/monitoring', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updatePricing: (payload) =>
    request('/api/settings/pricing', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  resetPricing: () =>
    request('/api/settings/pricing/reset', {
      method: 'POST',
    }),
};
