import { api } from '../api.js';
import { html, icon, badge, fmt, act, toast, emptyState, formData } from '../ui.js';

const MODS = ['top', 'ai_news', 'tech_news', 'emerging', 'youtube', 'tiktok', 'instagram'];
const LABEL = { top: 'Best ideas', ai_news: 'AI News', tech_news: 'Technology News', emerging: 'Emerging Tech', youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };
const NOTE = {
  ai_news: 'Public RSS feeds from AI news publishers (editable in Settings → Research).',
  tech_news: 'Public RSS feeds from technology news publishers.',
  emerging: 'Public RSS feeds about science and emerging technology.',
  youtube: 'Official YouTube Data API v3 search (needs your API key in Settings → Integrations). You can also add links manually.',
  tiktok: 'TikTok has no public trend API for this use, and private trend data is not scraped. Add trending links and notes you find yourself — they are scored with the next research run.',
  instagram: 'Instagram trend data is not available through a permitted public API. Add Reels links and notes manually — they are scored with the next research run.',
};

const scores = (s) => s ? html`<div class="small dim">${Object.entries(s).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(' · ')}</div>` : '';

function itemRow(it) {
  return html`<tr><td><span class="score">${it.total_score ?? '—'}</span></td>
    <td><b>${it.title}</b><div class="small muted">${it.explanation || it.summary || ''}</div>${scores(it.scores)}</td>
    <td class="small">${it.url ? html`<a href="${it.url}" target="_blank" rel="noopener noreferrer">${icon('link')} source</a>` : '—'}<div class="dim">${it.source || ''}</div><div class="dim">${it.published_at ? fmt.day(it.published_at) : ''}</div></td>
    <td><div class="row wrap"><button class="btn sm primary" data-prod="${it.id}">${icon('plus')} Produce</button><button class="btn sm" data-idea="${it.id}">Save idea</button></div></td></tr>`;
}

async function draw(el, mod) {
  const [r, s] = await Promise.all([api.get('/api/research'), api.get('/api/settings')]);
  const rs = s.settings.research;
  const items = mod === 'top' ? r.top : await api.get(`/api/research/items?module=${mod}&limit=60`);
  const latest = r.runs[0];
  el.querySelector('#body').innerHTML = String(html`
    ${r.running.length ? html`<div class="notice info">${icon('refresh')}<div>Research job #${r.running[0].id} is ${r.running[0].status}…</div></div>` : ''}
    ${mod !== 'top' ? html`<div class="notice ${['tiktok', 'instagram'].includes(mod) ? 'warn' : 'info'}">${icon('info')}<div>${NOTE[mod]}</div></div>` : ''}
    <div class="grid g3">
      <div class="card span2"><h3>${icon('search')} ${mod === 'top' ? `Top ${rs.topics_to_return} ideas from the latest run` : LABEL[mod]}
        <span class="right">${mod !== 'top' && rs.modules[mod] === false ? badge('paused', 'module off') : ''}</span></h3>
        ${items.length ? html`<div class="tbl-wrap"><table class="table"><thead><tr><th>Score</th><th>Idea</th><th>Source</th><th></th></tr></thead><tbody>${items.map(itemRow)}</tbody></table></div>`
          : emptyState(mod === 'top' ? 'No research yet — press “Run research”.' : 'No items for this module yet.', 'search')}
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h3>${icon('clock')} Latest run</h3>${latest ? html`<dl class="kv"><dt>Status</dt><dd>${badge(latest.status)}</dd><dt>Started</dt><dd>${fmt.date(latest.started_at)}</dd><dt>Duration</dt><dd>${fmt.dur(latest.started_at, latest.finished_at)}</dd></dl>
          <p class="small muted">${latest.summary || ''}</p>${(latest.errors || []).length ? html`<details><summary class="small" style="cursor:pointer;color:var(--warn)">${latest.errors.length} source issue(s)</summary><ul class="small muted">${latest.errors.map((e) => html`<li>${e}</li>`)}</ul></details>` : ''}` : emptyState('Never run')}</div>
        <div class="card"><h3>${icon('plus')} Add a manual link</h3>
          <form id="manual"><div class="field"><select name="module">${['tiktok', 'instagram', 'youtube', 'ai_news', 'tech_news', 'emerging'].map((m) => html`<option value="${m}" ${m === mod ? 'selected' : ''}>${LABEL[m]}</option>`)}</select></div>
          <div class="field"><input name="title" placeholder="What is the trend / idea?" required></div>
          <div class="field"><input name="url" placeholder="https:// link (video, post or article)"></div>
          <div class="field"><textarea name="notes" placeholder="Your research notes (why it's interesting, views you saw, etc.)"></textarea></div>
          <button class="btn primary" type="submit">Add — scored in next run</button></form>
          ${r.manual_pending.length ? html`<hr><div class="small muted">${r.manual_pending.length} manual item(s) waiting for the next run:</div>${r.manual_pending.map((m) => html`<div class="row small" style="margin-top:6px"><span class="badge b-idle plain">${m.module}</span><span class="grow">${m.title}</span><button class="btn ghost sm" data-delm="${m.id}">${icon('x')}</button></div>`)}` : ''}
        </div>
        <div class="card"><h3>${icon('gear')} Research settings <a class="right small" href="#/settings/research">Edit →</a></h3><dl class="kv small">
          <dt>Keywords</dt><dd>${rs.keywords.join(', ')}</dd><dt>Audience</dt><dd>${rs.audience}</dd><dt>Region · language</dt><dd>${rs.region} · ${rs.language}</dd>
          <dt>Hashtags</dt><dd>${rs.hashtags.join(' ')}</dd><dt>Frequency</dt><dd>${rs.frequency} at ${s.settings.schedule.research_time}</dd><dt>Duration limit</dt><dd>${rs.duration_minutes} min</dd>
          <dt>Topics returned</dt><dd>${rs.topics_to_return}</dd><dt>Categories</dt><dd>${rs.categories.join(', ')}</dd></dl></div>
      </div>
    </div>
    <div class="card" style="margin-top:16px"><h3>${icon('list')} Run history</h3>${r.runs.length ? html`<table class="table"><thead><tr><th>#</th><th>Status</th><th>Started</th><th>Summary</th></tr></thead><tbody>${r.runs.map((x) => html`<tr><td>${x.id}</td><td>${badge(x.status)}</td><td class="small">${fmt.date(x.started_at)}</td><td class="small muted">${x.summary || ''}</td></tr>`)}</tbody></table>` : emptyState('No runs yet')}</div>`);
}

export default {
  title: 'Research & Trends', sub: 'Permitted public sources and official APIs only — manual links for TikTok and Instagram',
  async render(el, params, ctx) {
    let mod = params[0] && MODS.includes(params[0]) ? params[0] : 'top';
    ctx.setActions(html`<button class="btn" id="runmod">${icon('play')} Run this module</button><button class="btn primary" id="runall">${icon('search')} Run research</button>`);
    el.innerHTML = String(html`<div class="tabs">${MODS.map((m) => html`<a href="#/research/${m}" class="${m === mod ? 'on' : ''}">${LABEL[m]}</a>`)}</div><div id="body"></div>`);
    await draw(el, mod);
    ctx.actionsEl.querySelector('#runall').onclick = (e) => act(e.currentTarget, () => api.post('/api/research/run', {}), 'Research queued — it runs in the background').then(() => draw(el, mod));
    ctx.actionsEl.querySelector('#runmod').onclick = (e) => { if (mod === 'top') return toast('Pick a module tab first'); act(e.currentTarget, () => api.post('/api/research/run', { module: mod }), `${LABEL[mod]} research queued`).then(() => draw(el, mod)); };
    el.onsubmit = async (e) => {
      if (e.target.id !== 'manual') return; e.preventDefault();
      await act(e.target.querySelector('button'), () => api.post('/api/research/manual', formData(e.target)), 'Link added');
      draw(el, mod);
    };
    el.onclick = async (e) => {
      const p = e.target.closest('[data-prod]'), i = e.target.closest('[data-idea]'), d = e.target.closest('[data-delm]');
      if (p) { const r = await act(p, () => api.post('/api/productions', { research_item_id: +p.dataset.prod }), 'Production created — approve the topic next'); location.hash = `#/workflow/${r.id}`; }
      if (i) await act(i, () => api.post(`/api/research/items/${i.dataset.idea}/to-idea`), 'Saved to idea library');
      if (d) { await api.del(`/api/research/manual/${d.dataset.delm}`); draw(el, mod); }
    };
    this._mod = mod;
  },
  pollMs: 7000,
  async poll(el, params) { if (!el.querySelector('form#manual input:focus, form#manual textarea:focus')) { const mod = params[0] && MODS.includes(params[0]) ? params[0] : 'top'; const r = await api.get('/api/research'); const was = el.dataset.running === '1'; el.dataset.running = r.running.length ? '1' : '0'; if (r.running.length || was) await draw(el, mod); } },
};
