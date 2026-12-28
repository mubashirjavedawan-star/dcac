import { api } from '../api.js';
import { html, icon, fmt, emptyState, badge } from '../ui.js';

const LABEL = { agent_started: 'Agent started', agent_completed: 'Agent completed task', research_completed: 'Research completed', script_created: 'Script created',
  video_rendered: 'Video rendered', approval_requested: 'Approval requested', error: 'Error occurred', expense_added: 'Expense added', schedule_executed: 'Schedule executed' };

export default {
  title: 'Activity & Logs', sub: 'Every agent action, approval, error and expense with timestamps',
  async render(el) {
    const st = { type: '', level: '', q: '' };
    el.innerHTML = String(html`<div class="card"><div class="row wrap" style="margin-bottom:14px"><select id="ft" style="max-width:240px"><option value="">All event types</option></select>
      <select id="fl" style="max-width:160px"><option value="">All levels</option><option value="info">Info</option><option value="warning">Warning</option><option value="error">Error</option></select>
      <input id="fq" placeholder="Search messages…" style="max-width:300px"><span class="grow"></span><span class="small dim" id="cnt"></span></div><div id="list"></div></div>`);
    const draw = async () => {
      const p = new URLSearchParams(Object.entries(st).filter(([, v]) => v));
      const r = await api.get(`/api/activity?${p}`);
      const sel = el.querySelector('#ft');
      if (sel.options.length === 1) [...new Set([...Object.keys(LABEL), ...r.types])].forEach((t) => sel.add(new Option(LABEL[t] || t.replace(/_/g, ' '), t)));
      el.querySelector('#cnt').textContent = `${r.items.length} events`;
      el.querySelector('#list').innerHTML = String(r.items.length ? html`<div class="tl">${r.items.map((a) => html`<div class="it ${a.level}"><div class="row"><span class="m grow">${a.message}</span>${a.level !== 'info' ? badge(a.level === 'error' ? 'error' : 'pending', a.level) : ''}</div>
        <div class="t">${fmt.date(a.ts)} · ${LABEL[a.type] || a.type.replace(/_/g, ' ')}${a.agent_key ? ` · ${a.agent_key}` : ''}${a.production_id ? html` · <a href="#/workflow/${a.production_id}">production #${a.production_id}</a>` : ''}</div>
        ${a.details && Object.keys(a.details).length ? html`<details><summary class="small dim" style="cursor:pointer">Details</summary><div class="pre">${JSON.stringify(a.details, null, 2)}</div></details>` : ''}</div>`)}</div>` : emptyState('No matching events', 'list'));
    };
    el.querySelector('#ft').onchange = (e) => { st.type = e.target.value; draw(); };
    el.querySelector('#fl').onchange = (e) => { st.level = e.target.value; draw(); };
    let t; el.querySelector('#fq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; draw(); }, 300); };
    await draw();
    this._draw = draw;
  },
  pollMs: 8000,
  async poll() { if (this._draw && !document.querySelector('#fq:focus')) await this._draw(); },
};
