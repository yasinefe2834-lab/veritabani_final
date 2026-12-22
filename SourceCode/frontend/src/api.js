const API_BASE = '/api';

/**
 * Oturum belirtecini localStorage uzerinden okur/yazar.
 */
export function getStoredAuth() {
  try {
    const raw = localStorage.getItem('stokzeka_auth');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(auth) {
  if (auth) {
    localStorage.setItem('stokzeka_auth', JSON.stringify(auth));
  } else {
    localStorage.removeItem('stokzeka_auth');
  }
}

/**
 * Backend API'ye JWT baslikli HTTP istegi gonderir.
 */
export async function apiFetch(endpoint, { method = 'GET', body = null, token = null } = {}) {
  const auth = getStoredAuth();
  const bearer = token || auth?.token;
  const headers = { 'Content-Type': 'application/json' };
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `İstek başarısız oldu (HTTP ${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Sayiyi Turk Lirasi biciminde formatlar.
 */
export function formatTL(val) {
  const num = Number(val || 0);
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 2
  }).format(num);
}

export function formatNumber(val) {
  return new Intl.NumberFormat('tr-TR').format(Number(val || 0));
}

/**
 * Tablo verisini UTF-8 BOM ile CSV dosyasi olarak indirir.
 */
export function downloadCsv(filename, columns, rows) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(',')];
  for (const r of rows) {
    lines.push(columns.map((c) => esc(r[c])).join(','));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
