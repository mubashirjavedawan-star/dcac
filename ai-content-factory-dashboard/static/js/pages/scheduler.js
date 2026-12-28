import { api } from '../api.js';
import { html, icon, badge, fmt, act, emptyState, formData } from '../ui.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function view(s, research) {
  return html`<div class="notice info">${icon('info')}<div>The scheduler only runs while this app is open and your PC is awake. Every scheduled action has a unique key per day, so it can never run twice. Jobs run one at a time.</div></div>
  <div class="grid g3"><div class="card"><h3>${icon('clock')} Automation ${s.automation_enabled ? badge('active', 'running') : badge('paused', 'paused')}</h3>
      <div class="row wrap">${s.automation_enabled ? html`<button class="btn" data-a="pause">${icon('pause')} Pause automation</button>` : html`<button class="btn primary" data-a="resume">${icon('play')} Resume automation</button>`}</div><hr>
      <div class="row wrap"><button class="btn" data-a="run_research">${icon('search')} Run research now</button><button class="btn" data-a="run_production">${icon('flow')} Start production now</button><button class="btn danger" data-a="stop_all">${icon('stop')} Stop all jobs</button></div>
      <hr><dl class="kv small"><dt>Clock thread</dt><dd>${s.running ? badge('active', 'running') : badge('error', 'stopped')}</dd><dt>Last tick</dt><dd>${fmt.date(s.last_tick)}</dd></dl></div>
    <div class="card span2"><h3>${icon('gear')} Schedule</h3><form id="sch"><div class="grid g3">
      <div class="field"><label class="f">Daily research time</label><input type="time" name="research_time" value="${s.research_time}"></div>
      <div class="field"><label class="f">Research duration limit (minutes)</label><input type="number" min="1" max="240" name="duration_minutes" value="${research.duration_minutes}"></div>
      <div class="field"><label class="f">Production start time</label><input type="time" name="production_time" value="${s.production_time}"></div>
      <div class="field"><label class="f">Daily video target</label><input type="number" min="0" max="5" name="daily_video_target" value="${s.daily_video_target}"></div></div>
      <label class="f">Run on</label><div class="row wrap" style="margin-bottom:14px">${DAYS.map((d, i) => html`<label class="row small" style="gap:6px"><input type="checkbox" name="day${i}" ${s.run_days.includes(i) ? 'checked' : ''} style="width:auto">${d}</label>`)}</div>
      <div class="row end"><button class="btn primary">Save schedule</button></div></form></div></div>
  <div class="grid g2" style="margin-top:16px"><div class="card"><h3>${icon('list')} Job queue (sequential)</h3>${s.queue.length ? html`<table class="table"><tbody>${s.queue.map((j) => html`<tr><td>#${j.id}</td><td class="mono small">${j.type}</td><td>${badge(j.status)}</td><td class="small dim">${fmt.ago(j.created_at)}</td><td><button class="btn sm danger" data-stop="${j.id}">Stop</button></td></tr>`)}</tbody></table>` : emptyState('Queue is empty')}</div>
    <div class="card"><h3>${icon('cal')} Recent scheduled runs</h3>${s.recent_scheduled.length ? html`<table class="table"><tbody>${s.recent_scheduled.map((j) => html`<tr><td class="mono small">${j.schedule_key}</td><td>${badge(j.status)}</td><td class="small dim">${fmt.date(j.created_at)}</td></tr>`)}</tbody></table>` : emptyState('Nothing scheduled has run yet')}</div></div>`;
}

export default {
  title: 'Scheduler', sub: 'Daily research and production — local, sequential and duplicate-safe',
  async render(el) {
    const draw = async () => { const [s, st] = await Promise.all([api.get('/api/scheduler'), api.get('/api/settings')]); el.innerHTML = String(view(s, st.settings.research)); };
    await draw();
    el.onclick = async (e) => {
      const a = e.target.closest('[data-a]'); if (a) { await act(a, () => api.post(`/api/scheduler/${a.dataset.a}`), 'Done'); return draw(); }
      const s = e.target.closest('[data-stop]'); if (s) { await act(s, () => api.post(`/api/jobs/${s.dataset.stop}/stop`), 'Stop requested'); draw(); }
    };
    el.onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const sched = (await api.get('/api/settings')).settings.schedule;
      Object.assign(sched, { research_time: d.research_time, production_time: d.production_time, daily_video_target: +d.daily_video_target, run_days: DAYS.map((_, i) => (d[`day${i}`] ? i : -1)).filter((i) => i >= 0) });
      await act(e.target.querySelector('button'), async () => { await api.put('/api/settings/schedule', sched); await api.put('/api/settings/research', { duration_minutes: +d.duration_minutes }); }, 'Schedule saved');
      draw();
    };
  },
  pollMs: 5000,
  async poll(el) { if (!el.querySelector('input:focus')) { const [s, st] = await Promise.all([api.get('/api/scheduler'), api.get('/api/settings')]); el.innerHTML = String(view(s, st.settings.research)); } },
};
