const API_TIMEOUT_MS = 12000;

export function getAuthToken(): string | null {
  try {
    const direct = localStorage.getItem('flontmie_token');
    if (direct && direct !== 'local_token_admin') return direct;
    const legacy = localStorage.getItem('flontmie_admin_auth');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (parsed?.token && parsed.token !== 'admin_token_live' && parsed.token !== 'local_token_admin') {
        return parsed.token;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function setAuthSession(token: string, user: unknown) {
  localStorage.setItem('flontmie_token', token);
  localStorage.setItem('flontmie_user', JSON.stringify(user));
  window.dispatchEvent(new Event('auth-change'));
}

export function clearAuthSession() {
  localStorage.removeItem('flontmie_token');
  localStorage.removeItem('flontmie_user');
  localStorage.removeItem('flontmie_admin_auth');
  window.dispatchEvent(new Event('auth-change'));
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? API_TIMEOUT_MS);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = options.skipAuth ? null : getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['X-Admin-Token'] = token;
  }

  try {
    const res = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new ApiError(`Unexpected response (${res.status})`, res.status);
    }

    if (!res.ok) {
      throw new ApiError(json?.error || json?.message || `HTTP ${res.status}`, res.status);
    }
    return json as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError('Request timed out connecting to MySQL API. Please retry.', 408);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function downloadCsv(filename: string, rows: Record<string, any>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: any) => {
    const s = val === null || val === undefined ? '' : String(val);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function fmtDate(val: string | null | undefined): string {
  if (!val) return '—';
  const d = new Date(val.includes('T') ? val : val.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function fmtDateTime(val: string | null | undefined): string {
  if (!val) return '—';
  const d = new Date(val.includes('T') ? val : val.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtCurrency(usd: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(usd || 0);
}
