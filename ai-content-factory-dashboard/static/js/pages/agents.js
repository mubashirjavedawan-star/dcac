import { api } from '../api.js';
import { html, icon, badge, fmt, drawer, act, toast, jsonView, emptyState, esc } from '../ui.js';
import { mountChat } from '../chatbox.js';

const initials = (n) => n.split(' ').map((w) => w[0]).join('').slice(0, 2);

function card(a) {
  const st = a.stats || {};
  return html`<div class="card agent-card">
    <div class="row"><div class="av">${initials(a.name)}</div><div class="grow"><b>${a.name}</b><div class="small dim">${a.role}</div></div>${badge(a.status)}</div>
    <div class="small muted" style="min-height:58px">${a.description}</div>
    <div class="row small dim"><span>✓ ${st.completed || 0} done</span><span>✕ ${st.failed || 0} failed</span><span>⏳ ${(st.queued || 0) + (st.running || 0)} active</span></div>
    ${a.last_error ? html`<div class="notice err small" style="margin:0">${icon('alert')}<span>${a.last_error.slice(0, 160)}</span></div>` : ''}
    <div class="row wrap">
      ${['research', 'orchestrator'].includes(a.key) ? html`<button class="btn sm" data-act="run" data-k="${a.key}">${icon('play')} Run</button>` : ''}
      ${a.paused ? html`<button class="btn sm ok" data-act="resume" data-k="${a.key}">${icon('play')} Resume</button>` : html`<button class="btn sm" data-act="pause" data-k="${a.key}">${icon('pause')} Pause</button>`}
      <button class="btn sm danger" data-act="stop" data-k="${a.key}">${icon('stop')} Stop</button>
      <button class="btn sm primary" data-open="${a.key}" style="margin-left:auto">Open</button>
    </div></div>`;
}

async function openAgent(key, refresh) {
  const a = await api.get(`/api/agents/${key}`);
  const d = drawer(html`<div class="hd"><div class="av" style="width:38px;height:38px;border-radius:11px;background:var(--grad);display:grid;place-items:center;font-weight:700">${initials(a.name)}</div>
    <div class="grow"><b>${a.name}</b><div class="small dim">${a.role} · key <span class="mono">${a.key}</span></div></div>${badge(a.status)}<button class="btn ghost" data-close>${icon('x')}</button></div>
    <div class="bd"><div class="tabs">${['Overview', 'Chat', 'Task history', 'Inputs & outputs', 'Errors'].map((t, i) => html`<a data-tab="${i}" class="${i === 0 ? 'on' : ''}">${t}</a>`)}</div><div id="tab"></div></div>`);
  const tab = d.el.querySelector('#tab');
  const tabs = [
    () => {
      tab.innerHTML = String(html`<form id="af">
        <div class="field"><label class="f">Responsibilities</label><textarea name="description" rows="3">${a.description}</textarea></div>
        <div class="field"><label class="f">Individual instructions (sent to Claude with every task)</label><textarea name="instructions" rows="6">${a.instructions}</textarea></div>
        <div class="field"><label class="f">Configurable settings (JSON, e.g. {"min_score": 6, "tone": "energetic"})</label><textarea name="config" rows="4" class="mono">${JSON.stringify(a.config || {}, null, 2)}</textarea></div>
        <div class="row field"><label class="toggle"><input type="checkbox" name="enabled" ${a.enabled ? 'checked' : ''}><span></span></label><span>Enabled (disabled agents' tasks wait in the queue)</span></div>
        <div class="row end"><button class="btn primary" type="submit">Save agent</button></div></form>
        <hr><dl class="kv"><dt>Last run</dt><dd>${fmt.date(a.last_run_at)}</dd><dt>Status</dt><dd>${badge(a.status)}</dd><dt>Updated</dt><dd>${fmt.date(a.updated_at)}</dd></dl>`);
      tab.querySelector('#af').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target; let cfg;
        try { cfg = JSON.parse(f.config.value || '{}'); } catch { return toast('Settings must be valid JSON', 'err'); }
        await act(f.querySelector('button'), () => api.put(`/api/agents/${key}`, { description: f.description.value, instructions: f.instructions.value, config: cfg, enabled: f.enabled.checked }), 'Agent saved');
        refresh();
      };
    },
    () => mountChat(tab, { agent: key, suggestions: key === 'fact_checker' ? ['Why did you reject the last topic?'] : key === 'script_writer' ? ['Improve the latest script', 'Suggest a better hook'] : key === 'research' ? ['Which topics are trending today?', "What is today's research progress?"] : ['What did you do last?'] }),
    () => {
      tab.innerHTML = a.jobs.length ? String(html`<div class="tbl-wrap"><table class="table"><thead><tr><th>#</th><th>Task</th><th>Status</th><th>Production</th><th>Started</th><th>Duration</th><th></th></tr></thead><tbody>
        ${a.jobs.map((j) => html`<tr><td>${j.id}</td><td class="mono">${j.type}</td><td>${badge(j.status)}</td><td>${j.production_id ? html`<a href="#/workflow/${j.production_id}">#${j.production_id}</a>` : '—'}</td>
        <td class="small">${fmt.date(j.started_at)}</td><td>${fmt.dur(j.started_at, j.finished_at)}</td><td>${['queued', 'running'].includes(j.status) ? html`<button class="btn sm danger" data-stop="${j.id}">Stop</button>` : ''}</td></tr>`)}
        </tbody></table></div>`) : String(emptyState('No tasks yet'));
      tab.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = () => act(b, () => api.post(`/api/jobs/${b.dataset.stop}/stop`), 'Stop requested')));
    },
    () => {
      tab.innerHTML = a.messages.length ? String(html`<div class="small dim" style="margin-bottom:10px">Structured messages exchanged between this agent and the orchestrator (newest first).</div>
        ${a.messages.map((m) => html`<div class="card flat" style="margin-bottom:10px"><div class="row small"><b>${m.from_agent}</b> → <b>${m.to_agent}</b> ${badge(m.kind === 'result' ? 'completed' : m.kind === 'error' ? 'error' : 'queued', m.kind)}<span class="grow"></span><span class="dim">job #${m.job_id} · ${fmt.date(m.created_at)}</span></div>
        <details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">Show payload</summary>${jsonView(m.payload)}</details></div>`)}`) : String(emptyState('No inputs/outputs recorded yet'));
    },
    () => {
      const errs = a.jobs.filter((j) => j.status === 'failed');
      tab.innerHTML = String(html`${a.last_error ? html`<div class="notice err">${icon('alert')}<div><b>Current error</b><br>${a.last_error}</div></div><button class="btn sm" id="clr">Mark as resolved</button><hr>` : html`<div class="notice ok">${icon('check')}No current error.</div>`}
        ${errs.length ? errs.map((j) => html`<div class="card flat" style="margin-bottom:10px"><div class="small dim">job #${j.id} · ${j.type} · ${fmt.date(j.finished_at)}</div><div style="margin-top:6px">${j.error}</div></div>`) : emptyState('No failed tasks')}`);
      const c = tab.querySelector('#clr'); if (c) c.onclick = () => act(c, () => api.post(`/api/agents/${key}/clear_error`), 'Cleared').then(refresh);
    },
  ];
  d.el.querySelectorAll('[data-tab]').forEach((t) => (t.onclick = () => { d.el.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === t)); tabs[+t.dataset.tab](); }));
  tabs[0]();
}

async function draw(el) {
  const r = await api.get('/api/agents');
  el.querySelector('#grid').innerHTML = r.agents.map((a) => String(card(a))).join('');
  el.querySelector('#worker').innerHTML = String(r.worker_alive ? badge('active', `Job worker running${r.current_job ? ` · job #${r.current_job}` : ''}`) : badge('error', 'Job worker not running'));
}

export default {
  title: 'Agent Control Center', sub: 'Each agent runs real jobs from the sequential queue — status reflects actual processes',
  async render(el, params) {
    el.innerHTML = String(html`<div class="notice info">${icon('info')}<div>Agents pass structured JSON between each other through the Master Orchestrator. One job runs at a time to protect your PC. <span id="worker"></span></div></div><div class="grid g4" id="grid"></div>`);
    await draw(el);
    el.onclick = async (e) => {
      const b = e.target.closest('[data-act]');
      if (b) { await act(b, () => api.post(`/api/agents/${b.dataset.k}/${b.dataset.act}`), 'Done'); return draw(el); }
      const o = e.target.closest('[data-open]');
      if (o) openAgent(o.dataset.open, () => draw(el));
    };
    if (params[0]) openAgent(params[0], () => draw(el));
  },
  pollMs: 4000,
  async poll(el) { if (!document.querySelector('.drawer')) await draw(el); },
};
