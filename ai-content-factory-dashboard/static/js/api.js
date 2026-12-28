// Thin fetch wrapper. The per-run token from the page is required for every write.
const TOKEN = document.querySelector('meta[name="cf-token"]').content;

async function req(method, url, body, isForm = false) {
  const opt = { method, headers: { 'X-CF-Token': TOKEN } };
  if (body !== undefined) {
    if (isForm) opt.body = body;
    else { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  }
  const r = await fetch(url, opt);
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) {
    const msg = (data && data.detail) ? (typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)) : `${r.status} ${r.statusText}`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  get: (u) => req('GET', u),
  post: (u, b = {}) => req('POST', u, b),
  put: (u, b = {}) => req('PUT', u, b),
  del: (u) => req('DELETE', u),
  upload: (u, file, field = 'file') => { const f = new FormData(); f.append(field, file); return req('POST', u, f, true); },
};
