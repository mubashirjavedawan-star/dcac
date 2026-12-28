import { api } from '../api.js';
import { html, icon, badge, fmt, act, toast, emptyState, modal, formData, barChart } from '../ui.js';

let CATS = [];
function ideaForm(i = {}) {
  return html`<h2>${i.id ? 'Edit idea' : 'New idea'}</h2><form id="if">
    <div class="field"><label class="f">Title</label><input name="title" value="${i.title || ''}" required></div>
    <div class="grid g2"><div class="field"><label class="f">Category</label><select name="category"><option value="">—</option>${CATS.map((c) => html`<option ${c === i.category ? 'selected' : ''}>${c}</option>`)}</select></div>
    <div class="field"><label class="f">Estimated potential (0–10)</label><input name="score" type="number" step="0.1" min="0" max="10" value="${i.score ?? ''}"></div></div>
    <div class="grid g2"><div class="field"><label class="f">Status</label><select name="status">${['new', 'planned', 'in_production', 'done', 'archived'].map((s) => html`<option ${s === (i.status || 'new') ? 'selected' : ''}>${s}</option>`)}</select></div>
    <div class="field"><label class="f">Planned date</label><input name="planned_date" type="date" value="${i.planned_date || ''}"></div></div>
    <div class="field"><label class="f">Source link</label><input name="source_url" value="${i.source_url || ''}"></div>
    <div class="field"><label class="f">Notes</label><textarea name="notes">${i.notes || ''}</textarea></div>
    <div class="field"><label class="f">Hooks (one per line)</label><textarea name="hooks" dir="auto">${(i.hooks || []).join('\n')}</textarea></div>
    <div class="row end"><button class="btn" type="button" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`;
}

function library(r) {
  return html`<div class="card"><h3>${icon('bulb')} Idea library <span class="right small dim">ranked by estimated potential</span></h3>
    ${r.ideas.filter((i) => i.status !== 'archived').length ? html`<div class="tbl-wrap"><table class="table"><thead><tr><th>Potential</th><th>Idea</th><th>Category</th><th>Status</th><th>Planned</th><th></th></tr></thead><tbody>
    ${r.ideas.filter((i) => i.status !== 'archived').map((i) => html`<tr><td><span class="score">${i.score ?? '—'}</span></td><td><b>${i.title}</b>
      ${(i.hooks || []).length ? html`<div class="small muted urdu" dir="auto">“${i.hooks[0]}”${i.hooks.length > 1 ? html` <span class="dim">+${i.hooks.length - 1} more</span>` : ''}</div>` : ''}<div class="small dim">${i.notes || ''}</div></td>
      <td class="small">${i.category || '—'}</td><td>${badge(i.status)}</td><td class="small">${i.planned_date || '—'}</td>
      <td><div class="row wrap"><button class="btn sm" data-hooks="${i.id}">Hooks</button><button class="btn sm" data-edit="${i.id}">Edit</button><button class="btn sm primary" data-prod="${i.id}">Produce</button><button class="btn ghost sm" data-arch="${i.id}">${icon('trash')}</button></div></td></tr>`)}
    </tbody></table></div>` : emptyState('No ideas yet. Add one, save one from Research, or ask Claude to suggest some.', 'bulb')}</div>`;
}

function insights(r) {
  return html`<div class="grid g2"><div class="card"><h3>${icon('alert')} Content gaps</h3><table class="table"><thead><tr><th>Category</th><th class="num">Produced</th><th class="num">In library</th><th></th></tr></thead><tbody>
    ${r.gaps.map((g) => html`<tr><td>${g.category}</td><td class="num">${g.produced}</td><td class="num">${g.in_library}</td><td>${g.gap ? badge('pending', 'gap') : badge('completed', 'covered')}</td></tr>`)}</tbody></table></div>
    <div class="card"><h3>${icon('chart')} Your performance by category</h3>${r.performance.length ? barChart(r.performance.map((p) => ({ label: p.category.split(' ')[0], values: [{ name: 'Avg views', v: p.avg_views }, { name: 'Best', v: p.best }] })))
      : emptyState('No linked video metrics yet. Enter metrics with a production ID on the Analytics page to analyse what works.', 'chart')}</div></div>`;
}

function cal(c) {
  const today = new Date().toLocaleDateString('en-CA');
  return html`<div class="card"><h3>${icon('cal')} Week of ${fmt.day(c.week_start)} <span class="right row"><button class="btn sm" data-wk="-7">←</button><button class="btn sm" data-wk="7">→</button></span></h3>
    <div class="cal">${c.days.map((d) => html`<div class="d ${d.date === today ? 'today' : ''}"><h4>${new Date(d.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</h4>
      ${d.ideas.map((i) => html`<div class="ev">${i.title}</div>`)}${d.productions.map((p) => html`<a href="#/workflow/${p.id}"><div class="ev p">#${p.id} ${p.title}</div></a>`)}</div>`)}</div>
    <div class="small dim" style="margin-top:8px">Purple: planned ideas (set a planned date) · Blue: productions started that day.</div></div>`;
}

export default {
  title: 'Ideas & Growth', sub: 'Idea library, hooks, content gaps, your own performance and the weekly calendar',
  async render(el, params, ctx) {
    const tab = params[0] || 'library';
    let week = null;
    CATS = (await api.get('/api/settings')).settings.content.categories;
    ctx.setActions(html`<button class="btn" id="sug">${icon('zap')} Suggest topics with Claude</button><button class="btn primary" id="add">${icon('plus')} New idea</button>`);
    el.innerHTML = String(html`<div class="tabs"><a href="#/ideas/library" class="${tab === 'library' ? 'on' : ''}">Library</a><a href="#/ideas/insights" class="${tab === 'insights' ? 'on' : ''}">Gaps & performance</a><a href="#/ideas/calendar" class="${tab === 'calendar' ? 'on' : ''}">Weekly calendar</a></div><div id="b"></div>`);
    const draw = async () => {
      const b = el.querySelector('#b');
      if (tab === 'calendar') b.innerHTML = String(cal(await api.get(`/api/calendar${week ? `?start=${week}` : ''}`)));
      else { const r = await api.get('/api/ideas'); this._ideas = r.ideas; b.innerHTML = String(tab === 'insights' ? insights(r) : library(r)); }
    };
    await draw();
    const edit = (i = {}) => modal(ideaForm(i), (m, close) => m.querySelector('#if').onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target); d.hooks = (d.hooks || '').split('\n').map((s) => s.trim()).filter(Boolean); d.score = d.score === null ? null : +d.score;
      await act(e.target.querySelector('.primary'), () => (i.id ? api.put(`/api/ideas/${i.id}`, d) : api.post('/api/ideas', d)), 'Idea saved'); close(); draw();
    });
    ctx.actionsEl.querySelector('#add').onclick = () => edit();
    ctx.actionsEl.querySelector('#sug').onclick = async (e) => { const r = await act(e.currentTarget, () => api.post('/api/ideas/suggest'), null); toast(`${r.created.length} idea(s) added`, 'ok'); draw(); };
    el.onclick = async (e) => {
      const g = (a) => e.target.closest(`[data-${a}]`);
      if (g('edit')) edit(this._ideas.find((i) => i.id === +g('edit').dataset.edit));
      if (g('hooks')) { await act(g('hooks'), () => api.post(`/api/ideas/${g('hooks').dataset.hooks}/hooks`), 'Hooks generated'); draw(); }
      if (g('prod')) { const r = await act(g('prod'), () => api.post('/api/productions', { idea_id: +g('prod').dataset.prod }), 'Production created'); location.hash = `#/workflow/${r.id}`; }
      if (g('arch')) { await api.del(`/api/ideas/${g('arch').dataset.arch}`); draw(); }
      if (g('wk')) { const c = await api.get(`/api/calendar${week ? `?start=${week}` : ''}`); const d = new Date(c.week_start + 'T00:00'); d.setDate(d.getDate() + +g('wk').dataset.wk); week = d.toLocaleDateString('en-CA'); draw(); }
    };
  },
};
