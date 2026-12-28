import { api } from './api.js';
import { html, icon, esc, badge } from './ui.js';

const NAV = [
  ['Studio'],
  ['overview', 'Overview', 'home'],
  ['agents', 'Agent Control Center', 'bot'],
  ['chat', 'AI Assistant', 'chat'],
  ['Production'],
  ['research', 'Research & Trends', 'search'],
  ['workflow', 'Workflow Board', 'flow'],
  ['approvals', 'Approval Center', 'shield', 'approvals'],
  ['ideas', 'Ideas & Growth', 'bulb'],
  ['Business'],
  ['analytics', 'Social Analytics', 'chart'],
  ['expenses', 'Subscriptions & Costs', 'wallet'],
  ['System'],
  ['scheduler', 'Scheduler', 'clock'],
  ['activity', 'Activity & Logs', 'list'],
  ['settings', 'Settings', 'gear'],
];

const pages = {};
let current = { name: null, timer: null };
const counts = { approvals: 0 };

function renderNav(active) {
  document.getElementById('nav').innerHTML = NAV.map((n) => {
    if (n.length === 1) return `<div class="nav-group">${esc(n[0])}</div>`;
    const [key, label, ic, cnt] = n;
    const c = cnt && counts[cnt] ? `<span class="count">${counts[cnt]}</span>` : '';
    return `<a href="#/${key}" class="${active === key ? 'on' : ''}">${icon(ic)}<span>${esc(label)}</span>${c}</a>`;
  }).join('');
}

async function refreshSide() {
  try {
    const o = await api.get('/api/overview');
    counts.approvals = o.approvals_pending;
    renderNav(current.name);
    const llm = o.llm;
    const ff = o.video_tools;
    document.getElementById('side-foot').innerHTML = String(html`
      <div class="row"><span>Claude</span>${llm.available ? badge('connected', llm.provider === 'claude_code' ? 'Claude Code' : llm.provider) : badge('error', 'Unavailable')}</div>
      <div class="row"><span>FFmpeg</span>${ff.available ? badge('connected', 'Ready') : badge('error', 'Missing')}</div>
      <div class="row"><span>Job worker</span>${o.tasks.running ? badge('running', 'Working') : badge('idle', 'Idle')}</div>
      <div class="row"><span>Automation</span>${o.scheduler.automation_enabled ? badge('active', 'On') : badge('paused', 'Paused')}</div>`);
  } catch (e) {
    document.getElementById('side-foot').innerHTML = `<div class="row"><span>Server</span><span class="badge b-err">Offline</span></div>`;
  }
}

async function route() {
  const hash = location.hash.replace(/^#\/?/, '') || 'overview';
  const [name, ...rest] = hash.split('/');
  clearInterval(current.timer);
  current = { name, timer: null };
  renderNav(name);
  const el = document.getElementById('page');
  const actions = document.getElementById('page-actions');
  actions.innerHTML = '';
  el.innerHTML = '<div class="empty">Loading…</div>';
  let mod;
  try {
    mod = pages[name] || (pages[name] = (await import(`./pages/${name}.js`)).default);
  } catch (e) {
    el.innerHTML = String(html`<div class="notice err">${icon('alert')}Page not found: ${name}</div>`);
    return;
  }
  document.getElementById('page-title').textContent = mod.title;
  document.getElementById('page-sub').textContent = mod.sub || '';
  document.title = `${mod.title} · AI Content Factory`;
  const ctx = { setActions: (h) => (actions.innerHTML = String(h)), actionsEl: actions, params: rest, rerender: route };
  try {
    el.classList.remove('page'); void el.offsetWidth; el.classList.add('page');
    await mod.render(el, rest, ctx);
  } catch (e) {
    el.innerHTML = String(html`<div class="notice err">${icon('alert')}<div><b>Could not load this page.</b><br>${e.message}</div></div>`);
  }
  if (mod.poll) current.timer = setInterval(() => { if (document.visibilityState === 'visible') mod.poll(el, rest, ctx).catch(() => {}); }, mod.pollMs || 5000);
}

window.addEventListener('hashchange', route);
route();
refreshSide();
setInterval(refreshSide, 8000);
