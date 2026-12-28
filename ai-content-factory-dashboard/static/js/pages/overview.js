import { api } from '../api.js';
import { html, icon, val, fmt, badge, progress, emptyState, act, toast } from '../ui.js';

const stat = (label, value, ic, cls = '', hint = '') => html`<div class="card stat ${cls}"><div class="ico">${icon(ic)}</div>
  <div class="label">${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;

function view(o) {
  const s = o.social;
  const pctMonth = o.monthly.target ? (100 * o.monthly.produced) / o.monthly.target : 0;
  const pctBiz = o.business.stages_total ? (100 * o.business.stages_completed) / o.business.stages_total : 0;
  const socialHint = s.has_data ? 'From your recorded metrics' : 'No platform connected or entered yet';
  const pf = Object.entries(s.platforms);
  return html`
  ${!o.llm.available ? html`<div class="notice warn">${icon('alert')}<div><b>Claude is unavailable.</b> ${o.llm.detail} — research ranking, fact checking and script writing need Claude. <a href="#/settings/llm">Settings</a></div></div>` : ''}
  ${!o.video_tools.available ? html`<div class="notice warn">${icon('alert')}<div><b>FFmpeg not found.</b> Video rendering needs FFmpeg on PATH (Windows: <span class="mono">winget install Gyan.FFmpeg</span>).</div></div>` : ''}
  <div class="grid g4">
    ${stat('Total AI agents', o.agents.total, 'bot', '', `${o.agents.active} active · ${o.agents.idle} idle`)}
    ${stat('Running now', o.agents.running, 'zap', 'blue', `${o.tasks.queued} task(s) queued`)}
    ${stat('Failed agents', o.agents.failed, 'alert', o.agents.failed ? 'red' : '', o.agents.failed ? 'See Agent Control Center' : 'No errors')}
    ${stat('Pending approvals', o.approvals_pending, 'shield', 'amber', o.approvals_pending ? 'Waiting for you' : 'Nothing waiting')}
  </div>
  <div class="grid g4" style="margin-top:16px">
    ${stat('Running tasks', o.tasks.running, 'play', 'blue')}
    ${stat('Completed tasks', fmt.n(o.tasks.completed), 'check', 'green', `${o.tasks.failed} failed`)}
    ${stat('Videos produced', o.videos.produced, 'film', '', 'Rendered by the Video Editor')}
    ${stat('Videos published', o.videos.published, 'share', '', o.videos.published_note)}
  </div>
  <div class="grid g4" style="margin-top:16px">
    ${stat('Total views', val(s.views, fmt.n, s.has_data ? 'No data' : 'Not connected'), 'eye', 'blue', socialHint)}
    ${stat('Total likes', val(s.likes, fmt.n, s.has_data ? 'No data' : 'Not connected'), 'heart', '', socialHint)}
    ${stat('Comments · Shares', s.comments === null && s.shares === null ? val(null, fmt.n, s.has_data ? 'No data' : 'Not connected') : html`${val(s.comments)} · ${val(s.shares)}`, 'msg', '', socialHint)}
    ${stat('Followers & subscribers', val(s.followers, fmt.n, s.has_data ? 'No data' : 'Not connected'), 'users', 'green', socialHint)}
  </div>
  <div class="grid g3" style="margin-top:16px">
    <div class="card"><h3>${icon('cal')} Monthly production</h3>
      <div class="row"><div class="stat"><div class="value">${o.monthly.produced} <span class="muted" style="font-size:15px">/ ${o.monthly.target}</span></div></div></div>
      ${progress(pctMonth)}<div class="small dim" style="margin-top:6px">${pctMonth.toFixed(0)}% of this month's target (daily target × days)</div>
      <hr><h3>${icon('zap')} Overall business progress</h3>
      ${progress(pctBiz)}
      <div class="small dim" style="margin-top:6px">${o.business.stages_completed} of ${o.business.stages_total} workflow stages done · ${o.business.completed_productions} of ${o.business.productions} productions complete</div>
    </div>
    <div class="card"><h3>${icon('chart')} Platforms</h3>
      ${pf.map(([p, v]) => html`<div class="row" style="padding:9px 0;border-bottom:1px solid #1a1a23">
        <b style="width:90px;text-transform:capitalize">${p}</b><span class="grow small muted">${v.has_data ? html`${val(v.views, fmt.compact)} views · ${val(v.followers, fmt.compact)} followers` : 'No data entered'}</span>
        ${badge(v.status === 'connected' ? 'connected' : 'not_connected', v.status === 'connected' ? 'API connected' : 'Not connected')}</div>`)}
      <div class="small dim" style="margin-top:10px">Manual entry and CSV import are on the Social Analytics page.</div>
    </div>
    <div class="card"><h3>${icon('flow')} Active productions <a class="right small" href="#/workflow">Board →</a></h3>
      ${o.active_productions.length ? o.active_productions.map((p) => html`<a href="#/workflow/${p.id}" class="row" style="padding:8px 0;border-bottom:1px solid #1a1a23;color:inherit;text-decoration:none">
        <span class="grow"><b>#${p.id}</b> ${p.title}<br><span class="small dim">${(p.current_stage || '').replace(/_/g, ' ')} · ${fmt.ago(p.updated_at)}</span></span>${badge(p.status)}</a>`)
        : emptyState('No productions yet. Start one from Research or the Workflow Board.', 'flow')}
    </div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>${icon('list')} Recent activity <a class="right small" href="#/activity">All →</a></h3>
      ${o.recent_activity.length ? html`<div class="tl">${o.recent_activity.map((a) => html`<div class="it ${a.level}"><div class="m">${a.message}</div><div class="t">${fmt.date(a.ts)} · ${a.type.replace(/_/g, ' ')}</div></div>`)}</div>` : emptyState('No activity yet')}
    </div>
    <div class="card"><h3>${icon('zap')} Quick actions</h3>
      <div class="grid g2">
        <button class="btn" data-a="research">${icon('search')} Run research now</button>
        <button class="btn primary" data-a="production">${icon('plus')} Start a production</button>
        <a class="btn" href="#/approvals">${icon('shield')} Review approvals</a>
        <a class="btn" href="#/chat">${icon('chat')} Ask the assistant</a>
      </div>
      <hr><dl class="kv">
        <dt>Claude</dt><dd>${o.llm.available ? badge('connected', o.llm.provider) : badge('error', 'unavailable')} <span class="small dim">${o.llm.detail}</span></dd>
        <dt>FFmpeg</dt><dd>${o.video_tools.available ? badge('connected', 'ready') : badge('error', 'missing')} <span class="small dim">${o.video_tools.version || ''}</span></dd>
        <dt>Automation</dt><dd>${o.scheduler.automation_enabled ? badge('active', 'on') : badge('paused', 'paused')} <span class="small dim">research ${o.scheduler.research_time} · production ${o.scheduler.production_time}</span></dd>
      </dl>
    </div>
  </div>`;
}

export default {
  title: 'Overview', sub: 'Live status from your database — nothing here is estimated',
  async render(el) {
    el.innerHTML = String(view(await api.get('/api/overview')));
    el.onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'research') await act(b, () => api.post('/api/scheduler/run_research'), 'Research queued');
      if (b.dataset.a === 'production') { const r = await act(b, () => api.post('/api/productions', {}), 'Production started'); location.hash = `#/workflow/${r.id}`; }
    };
  },
  pollMs: 6000,
  async poll(el) { el.innerHTML = String(view(await api.get('/api/overview'))); },
};
