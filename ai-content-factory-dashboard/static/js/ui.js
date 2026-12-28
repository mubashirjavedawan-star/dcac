// UI helpers: safe HTML templating, icons, formatting, badges, charts, toasts, modals, drawers.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
// html`...` escapes every interpolation unless it is raw() or an array of raw()
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) {
      const v = vals[i];
      if (v instanceof Raw) out += v.s;
      else if (Array.isArray(v)) out += v.map((x) => (x instanceof Raw ? x.s : esc(x))).join('');
      else if (v === false || v === null || v === undefined) out += '';
      else out += esc(v);
    }
  });
  return raw(out);
}

const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  bot: 'M12 8V4H8M4 12h16v8H4zM2 14h2M20 14h2M9 16v0M15 16v0M8 8h8a2 2 0 0 1 2 2v2H6v-2a2 2 0 0 1 2-2z',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  flow: 'M5 3h4v4H5zM15 10h4v4h-4zM5 17h4v4H5zM7 7v10M9 12h6',
  check: 'M20 6 9 17l-5-5',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  bulb: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
  chart: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  wallet: 'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7M16 14h.01',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  play: 'M6 4l14 8-14 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', stop: 'M5 5h14v14H5z',
  plus: 'M12 5v14M5 12h14', x: 'M18 6 6 18M6 6l12 12', refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z',
  msg: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5z',
  share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  film: 'M2 2h20v20H2zM7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z', alert: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01', cal: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6', zap: 'M13 2 3 14h9l-1 8 10-12h-9z', db: 'M12 8c5 0 9-1.3 9-3s-4-3-9-3-9 1.3-9 3 4 3 9 3zM3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3',
};
export const icon = (n, cls = '') => raw(`<svg class="${cls}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n] || P.info}"/></svg>`);

export const fmt = {
  n: (v) => (v === null || v === undefined ? null : Number(v).toLocaleString()),
  compact: (v) => (v === null || v === undefined ? null : Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v)),
  money: (v, c = 'USD') => (v === null || v === undefined ? null : `${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c}`),
  date: (s) => (s ? new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'),
  day: (s) => (s ? new Date(s).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—'),
  ago: (s) => {
    if (!s) return '—';
    const d = (Date.now() - new Date(s).getTime()) / 1000;
    if (d < 60) return 'just now'; if (d < 3600) return `${Math.floor(d / 60)}m ago`;
    if (d < 86400) return `${Math.floor(d / 3600)}h ago`; return `${Math.floor(d / 86400)}d ago`;
  },
  dur: (a, b) => { if (!a || !b) return '—'; const s = (new Date(b) - new Date(a)) / 1000; return s < 60 ? `${s.toFixed(0)}s` : `${(s / 60).toFixed(1)}m`; },
};
// value or a clear "No data" marker — never a fake zero
export const val = (v, f = fmt.n, label = 'No data') => (v === null || v === undefined ? html`<span class="nodata">${label}</span>` : esc(f(v)));

const BADGE = {
  completed: 'b-ok', approved: 'b-ok', idle: 'b-idle', active: 'b-ok', connected: 'b-ok', passed: 'b-ok',
  running: 'b-run', queued: 'b-run', awaiting_approval: 'b-wait', pending: 'b-wait', paused: 'b-wait', blocked: 'b-wait',
  changes_requested: 'b-wait', failed: 'b-err', error: 'b-err', rejected: 'b-err', cancelled: 'b-idle',
  not_connected: 'b-idle', superseded: 'b-idle', new: 'b-purple', planned: 'b-purple', in_production: 'b-run', done: 'b-ok', archived: 'b-idle',
};
export const badge = (s, text) => html`<span class="badge ${BADGE[s] || 'b-idle'}">${(text || s || '').replace(/_/g, ' ')}</span>`;

// ------------------------------------------------------------- toasts / modal / drawer
export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`; el.textContent = msg;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), kind === 'err' ? 7000 : 3500);
}
export function modal(content, onMount) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = String(content);
  const close = () => { ov.remove(); m.remove(); };
  ov.onclick = close;
  document.body.append(ov, m);
  m.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  onMount && onMount(m, close);
  return close;
}
export function drawer(content, onMount) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  const d = document.createElement('div'); d.className = 'drawer'; d.innerHTML = String(content);
  const close = () => { ov.remove(); d.remove(); window.removeEventListener('keydown', esck); };
  const esck = (e) => e.key === 'Escape' && close();
  ov.onclick = close; window.addEventListener('keydown', esck);
  document.body.append(ov, d);
  d.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  onMount && onMount(d, close);
  return { el: d, close };
}
export function confirmBox(text, okLabel = 'Confirm') {
  return new Promise((res) => {
    modal(html`<h2>Please confirm</h2><p class="muted">${text}</p><div class="row end"><button class="btn" data-close>Cancel</button><button class="btn primary" id="cfm">${okLabel}</button></div>`,
      (m, close) => { m.querySelector('#cfm').onclick = () => { close(); res(true); }; m.querySelector('[data-close]').addEventListener('click', () => res(false)); });
  });
}
// run an async action with button feedback + toast on error
export async function act(btn, fn, okMsg) {
  const old = btn ? btn.innerHTML : null;
  if (btn) { btn.disabled = true; btn.innerHTML = 'Working…'; }
  try { const r = await fn(); okMsg && toast(okMsg, 'ok'); return r; }
  catch (e) { toast(e.message, 'err'); throw e; }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}
export const formData = (form) => {
  const o = {};
  new FormData(form).forEach((v, k) => { o[k] = v === '' ? null : v; });
  form.querySelectorAll('input[type=checkbox]').forEach((c) => (o[c.name] = c.checked));
  return o;
};

// ------------------------------------------------------------- charts (pure SVG, offline)
const COLORS = ['#8b5cf6', '#3b82f6', '#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#f87171'];
export const color = (i) => COLORS[i % COLORS.length];

export function lineChart(series, { h = 220, labels = [] } = {}) {
  const W = 640, H = h, pl = 44, pr = 12, pt = 12, pb = 26;
  const all = series.flatMap((s) => s.values.filter((v) => v !== null && v !== undefined));
  if (!all.length) return html`<div class="empty">${icon('chart')}<div>No data yet</div></div>`;
  const max = Math.max(...all) * 1.1 || 1, min = 0;
  const n = Math.max(...series.map((s) => s.values.length));
  const x = (i) => pl + (n <= 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (n - 1));
  const y = (v) => pt + (H - pt - pb) * (1 - (v - min) / (max - min));
  let g = '';
  for (let t = 0; t <= 4; t++) {
    const v = min + ((max - min) * t) / 4, yy = y(v);
    g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="#20202b"/><text x="${pl - 6}" y="${yy + 3}" text-anchor="end">${esc(fmt.compact(v))}</text>`;
  }
  const step = Math.ceil(labels.length / 8) || 1;
  labels.forEach((l, i) => { if (i % step === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`; });
  series.forEach((s, si) => {
    const pts = s.values.map((v, i) => (v === null || v === undefined ? null : [x(i), y(v)])).filter(Boolean);
    if (!pts.length) return;
    const c = s.color || color(si);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    g += `<path d="${d}L${pts[pts.length - 1][0]},${H - pb}L${pts[0][0]},${H - pb}Z" fill="${c}" opacity=".08"/>`;
    g += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round"/>`;
    pts.forEach((p) => (g += `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="${c}"/>`));
  });
  const leg = series.map((s, i) => `<span><i style="background:${s.color || color(i)}"></i>${esc(s.name)}</span>`).join('');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg><div class="legend">${leg}</div>`);
}

export function barChart(groups, { h = 220, stacked = false, money = false } = {}) {
  // groups: [{label, values:[{name, v}]}]
  const W = 640, H = h, pl = 50, pr = 10, pt = 12, pb = 28;
  const names = [...new Set(groups.flatMap((g) => g.values.map((v) => v.name)))];
  const totals = groups.map((g) => (stacked ? g.values.reduce((a, b) => a + (b.v || 0), 0) : Math.max(0, ...g.values.map((v) => v.v || 0))));
  const max = Math.max(...totals, 0) * 1.12;
  if (!groups.length || !max) return html`<div class="empty">${icon('chart')}<div>No data yet</div></div>`;
  const bw = (W - pl - pr) / groups.length;
  const y = (v) => pt + (H - pt - pb) * (1 - v / max);
  let g = '';
  for (let t = 0; t <= 4; t++) { const v = (max * t) / 4, yy = y(v); g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="#20202b"/><text x="${pl - 6}" y="${yy + 3}" text-anchor="end">${esc(fmt.compact(v))}</text>`; }
  groups.forEach((gr, gi) => {
    const x0 = pl + gi * bw + bw * 0.18, inner = bw * 0.64;
    let acc = 0;
    gr.values.forEach((v) => {
      const ci = names.indexOf(v.name), c = color(ci);
      if (stacked) { const top = y(acc + (v.v || 0)), bot = y(acc); g += `<rect x="${x0}" y="${top}" width="${inner}" height="${Math.max(0, bot - top)}" rx="3" fill="${c}"/>`; acc += v.v || 0; }
      else { const w = inner / names.length, xx = x0 + ci * w; g += `<rect x="${xx}" y="${y(v.v || 0)}" width="${w - 2}" height="${H - pb - y(v.v || 0)}" rx="3" fill="${c}"/>`; }
    });
    g += `<text x="${pl + gi * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(gr.label)}</text>`;
  });
  const leg = names.map((nm, i) => `<span><i style="background:${color(i)}"></i>${esc(nm)}</span>`).join('');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg><div class="legend">${leg}</div>`);
}

export function donut(items, { size = 170, center = '' } = {}) {
  const tot = items.reduce((a, b) => a + (b.v || 0), 0);
  if (!tot) return html`<div class="empty">${icon('chart')}<div>No data yet</div></div>`;
  const r = 62, c = 2 * Math.PI * r; let off = 0, g = '';
  items.forEach((it, i) => { const len = (it.v / tot) * c; g += `<circle r="${r}" cx="85" cy="85" fill="none" stroke="${color(i)}" stroke-width="20" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 85 85)"/>`; off += len; });
  const leg = items.map((it, i) => `<div class="row small"><i style="width:9px;height:9px;border-radius:3px;background:${color(i)}"></i><span class="grow muted">${esc(it.name)}</span><b>${esc(it.label ?? fmt.n(it.v))}</b></div>`).join('');
  return raw(`<div class="row" style="gap:18px;align-items:center"><svg viewBox="0 0 170 170" width="${size}" height="${size}">${g}<text x="85" y="90" text-anchor="middle" style="fill:#ecebf4;font-size:15px;font-weight:700">${esc(center)}</text></svg><div class="grow" style="display:grid;gap:6px">${leg}</div></div>`);
}

export const progress = (pct) => html`<div class="bar"><i style="width:${Math.max(0, Math.min(100, pct || 0)).toFixed(1)}%"></i></div>`;

export const emptyState = (text, ic = 'info') => html`<div class="empty">${icon(ic)}<div>${text}</div></div>`;

export function jsonView(obj) {
  return html`<div class="pre">${JSON.stringify(obj, null, 2)}</div>`;
}
