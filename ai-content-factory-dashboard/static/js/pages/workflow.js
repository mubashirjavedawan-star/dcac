import { api } from '../api.js';
import { html, icon, badge, fmt, act, toast, emptyState, jsonView, confirmBox, esc } from '../ui.js';

const AGENT_NAME = { research: 'Research Agent', fact_checker: 'Fact Checker', script_writer: 'Script Writer', visual_director: 'Visual Director',
  video_editor: 'Video Editor', quality_control: 'Quality Control', seo_manager: 'SEO Manager', orchestrator: 'Orchestrator' };
const who = (s) => (s.kind === 'approval' ? 'You (approval)' : s.kind === 'system' ? 'System check' : AGENT_NAME[s.agent_key] || s.agent_key);

function list(prods) {
  if (!prods.length) return emptyState('No productions yet. Start one here or from a research idea.', 'flow');
  return html`<div class="grid g3">${prods.map((p) => html`<a class="card" href="#/workflow/${p.id}" style="color:inherit;text-decoration:none">
    <div class="row"><b class="grow">#${p.id} ${p.title}</b>${badge(p.status)}</div>
    <div class="small dim" style="margin-top:4px">Stage: ${(p.current_stage || '').replace(/_/g, ' ')} · updated ${fmt.ago(p.updated_at)}</div>
    <div class="mini-pipe">${p.stages.map((s) => html`<i class="${s.status}" title="${s.name}: ${s.status}"></i>`)}</div></a>`)}</div>`;
}

function stageOutput(s, p) {
  const o = s.output || {};
  if (s.stage_key === 'script_writing' && o.scenes) {
    return html`<div class="card flat"><div class="small dim">Hook</div><div class="urdu" dir="rtl">${o.hook}</div><hr>
      ${o.scenes.map((sc, i) => html`<div style="margin-bottom:10px"><div class="small dim">Scene ${i + 1} · on screen: ${sc.on_screen_text}</div><div class="urdu" dir="rtl">${sc.narration}</div></div>`)}
      <hr><div class="small dim">Call to action</div><div class="urdu" dir="rtl">${o.cta}</div>
      <div class="small dim" style="margin-top:8px">${o.word_count} words · ~${o.estimated_seconds}s · by ${o.provider}</div></div>`;
  }
  if (s.stage_key === 'visual_planning' && o.scenes) {
    return html`<div class="small muted" style="margin-bottom:8px">${o.style} · Music: ${o.music}</div><div class="tbl-wrap"><table class="table"><thead><tr><th>Scene</th><th>Shot</th><th>Find footage</th><th>Upload as</th></tr></thead><tbody>
      ${o.scenes.map((sc) => html`<tr><td>${sc.scene}<div class="dim small">${sc.duration}s</div></td><td>${sc.shot}<div class="small dim">${sc.motion || ''} · ${sc.typography || ''}</div></td>
      <td class="small">${Object.entries(sc.search_links || {}).map(([k, u]) => html`<a href="${u}" target="_blank" rel="noopener noreferrer">${k}</a> `)}<div class="dim">${(sc.search_terms || []).join(', ')}</div></td><td class="mono">${sc.file}.mp4</td></tr>`)}</tbody></table></div>
      <div class="notice info small" style="margin-top:10px">${icon('info')}${o.instructions}</div>`;
  }
  if (s.stage_key === 'fact_check' && o.claims) {
    return html`<div class="notice ${o.verdict === 'approved' ? 'ok' : 'err'}">${icon(o.verdict === 'approved' ? 'check' : 'alert')}<div><b>${o.verdict}</b> — ${o.summary}</div></div>
      <table class="table"><thead><tr><th>Claim</th><th>Status</th><th>Source</th></tr></thead><tbody>${o.claims.map((c) => html`<tr><td>${c.claim}</td><td>${badge(c.status === 'verified' ? 'completed' : c.status === 'false' ? 'error' : 'pending', c.status)}</td><td class="small">${c.source}</td></tr>`)}</tbody></table>`;
  }
  if (s.stage_key === 'publishing_prep' && o.youtube) {
    return html`<div class="notice info small">${icon('info')}${o.note}</div><div class="grid g3">${['tiktok', 'youtube', 'instagram'].map((k) => html`<div class="card flat"><h3 style="text-transform:capitalize">${k}</h3>
      ${o[k].title ? html`<div class="small dim">Title</div><div dir="auto" class="urdu">${o[k].title}</div>` : ''}
      <div class="small dim">${o[k].caption ? 'Caption' : 'Description'}</div><div dir="auto" style="white-space:pre-wrap">${o[k].caption || o[k].description}</div>
      <div class="small dim" style="margin-top:6px">${(o[k].hashtags || o[k].tags || []).join(' ')}</div><button class="btn sm" data-copy="${k}" style="margin-top:8px">Copy</button></div>`)}</div>`;
  }
  if (s.stage_key === 'quality_control' && o.checks) {
    return html`<table class="table"><tbody>${o.checks.map((c) => html`<tr><td>${c.check}</td><td>${badge(c.ok ? 'passed' : 'failed', c.ok ? 'pass' : 'fail')}</td><td class="mono">${c.value}</td></tr>`)}</tbody></table>
      ${o.review ? html`<div class="small muted" style="margin-top:8px">Editorial review ${o.review.score ? `(${o.review.score}/10)` : ''}: ${(o.review.notes || []).join(' · ')}</div>` : ''}`;
  }
  if (s.stage_key === 'final_preview' && p.video_url) return html`<video controls src="${p.video_url}"></video>`;
  if (s.stage_key === 'research' && o.top) {
    return html`${o.top.map((t, i) => html`<div class="row" style="padding:6px 0;border-bottom:1px solid #1a1a23"><span class="score">${t.total_score ?? '—'}</span><span class="grow">${i + 1}. ${t.title}</span>${t.url ? html`<a class="small" href="${t.url}" target="_blank" rel="noopener noreferrer">source</a>` : ''}</div>`)}`;
  }
  return Object.keys(o).length ? jsonView(o) : html`<div class="small dim">No output yet.</div>`;
}

function stageDetail(s, p) {
  return html`<div class="card" style="margin-top:16px"><h3>${s.name} ${badge(s.status)}<span class="right row">
      ${['failed', 'rejected', 'completed'].includes(s.status) && s.kind !== 'approval' ? html`<button class="btn sm" data-retry="${s.id}">${icon('refresh')} Retry</button>` : ''}
      ${s.status === 'awaiting_approval' ? html`<a class="btn sm primary" href="#/approvals">${icon('shield')} Review</a>` : ''}</span></h3>
    <dl class="kv small"><dt>Assigned to</dt><dd>${who(s)}</dd><dt>Started</dt><dd>${fmt.date(s.started_at)}</dd><dt>Completed</dt><dd>${fmt.date(s.completed_at)}</dd><dt>Attempts</dt><dd>${s.attempts}</dd></dl>
    ${s.error ? html`<div class="notice err" style="margin-top:12px">${icon('alert')}<div>${s.error}</div></div>` : ''}
    ${s.stage_key === 'fact_check' && s.status === 'rejected' ? html`<button class="btn" data-backtopic>${icon('refresh')} Choose another topic</button>` : ''}
    <hr>${stageOutput(s, p)}</div>`;
}

function assets(p) {
  const plan = (p.stages.find((s) => s.stage_key === 'visual_planning') || {}).output;
  const need = plan && plan.scenes ? plan.scenes.map((s) => s.file) : [];
  const have = new Set(p.assets.map((a) => a.name.replace(/\.[^.]+$/, '')));
  return html`<div class="card"><h3>${icon('upload')} Footage, voiceover & music</h3>
    <div class="small muted">Files are stored in <span class="mono">${p.assets_folder}</span>. Only use footage/music you have the licence for.</div>
    ${need.length ? html`<div class="row wrap" style="margin:10px 0">${need.map((n) => html`<span class="badge ${have.has(n) ? 'b-ok' : 'b-wait'}">${n}</span>`)}<span class="badge ${have.has('voiceover') ? 'b-ok' : 'b-wait'}">voiceover</span><span class="badge ${have.has('music') ? 'b-ok' : 'b-idle'}">music (optional)</span></div>` : html`<div class="small dim" style="margin:10px 0">The shot list appears after the visual plan is created.</div>`}
    <div class="row wrap"><input type="file" id="af" multiple style="max-width:340px"><button class="btn" id="up">${icon('upload')} Upload</button></div>
    <div class="small dim" style="margin-top:6px">Name files exactly: scene01.mp4 … (or .mov/.jpg/.png), voiceover.mp3/.wav, music.mp3, sfx_transition.mp3</div>
    ${p.assets.length ? html`<table class="table" style="margin-top:10px"><tbody>${p.assets.map((a) => html`<tr><td class="mono">${a.name}</td><td class="num small dim">${(a.size / 1048576).toFixed(1)} MB</td></tr>`)}</tbody></table>` : ''}
    <hr><form id="lic" class="row"><input name="text" placeholder="Music licence note (e.g. Pixabay Content License, track URL)"><button class="btn sm">Save licence</button></form></div>`;
}

async function detail(el, id, sel) {
  const p = await api.get(`/api/productions/${id}`);
  const cur = sel ? p.stages.find((s) => s.id === sel) : (p.stages.find((s) => !['completed', 'pending'].includes(s.status)) || p.stages.find((s) => s.status === 'pending') || p.stages[p.stages.length - 1]);
  el.innerHTML = String(html`<div class="row" style="margin-bottom:14px"><a class="btn ghost sm" href="#/workflow">← All productions</a><h2 class="grow" style="margin:0;font-size:17px">#${p.id} ${p.title}</h2>${badge(p.status)}
      ${p.status !== 'cancelled' && p.status !== 'completed' ? html`<button class="btn sm danger" id="cancel">Cancel production</button>` : ''}</div>
    <div class="pipe">${p.stages.map((s, i) => html`<div class="stage ${s.status} ${cur && s.id === cur.id ? 'sel' : ''}" data-stage="${s.id}">
      <div class="n">STAGE ${i + 1}</div><div class="nm">${s.name}</div>${badge(s.status)}<div class="ag">${who(s)}</div>
      <div class="small dim">${s.completed_at ? `done ${fmt.ago(s.completed_at)}` : s.started_at ? `started ${fmt.ago(s.started_at)}` : ''}</div></div>`)}</div>
    <div class="grid g3"><div class="span2">${cur ? stageDetail(cur, p) : ''}</div><div style="margin-top:16px">${assets(p)}
      <div class="card" style="margin-top:16px"><h3>${icon('list')} Jobs</h3>${p.jobs.length ? html`<table class="table"><tbody>${p.jobs.slice(0, 12).map((j) => html`<tr><td class="mono small">${j.type}</td><td>${badge(j.status)}</td><td class="small dim">${fmt.ago(j.created_at)}</td>
        <td>${['queued', 'running'].includes(j.status) ? html`<button class="btn sm danger" data-stopjob="${j.id}">Stop</button>` : ''}</td></tr>`)}</tbody></table>` : emptyState('No jobs')}</div></div></div>`);
  el.dataset.sel = cur ? cur.id : '';
  el.onclick = async (e) => {
    const st = e.target.closest('[data-stage]'); if (st) return detail(el, id, +st.dataset.stage);
    const r = e.target.closest('[data-retry]'); if (r) { await act(r, () => api.post(`/api/stages/${r.dataset.retry}/retry`), 'Stage queued again'); return detail(el, id, +r.dataset.retry); }
    const sj = e.target.closest('[data-stopjob]'); if (sj) { await act(sj, () => api.post(`/api/jobs/${sj.dataset.stopjob}/stop`), 'Stop requested'); return detail(el, id, cur.id); }
    if (e.target.closest('[data-backtopic]')) { await act(e.target.closest('button'), () => api.post(`/api/productions/${id}/action/back_to_topic`), 'Topic selection reopened'); return detail(el, id); }
    const cp = e.target.closest('[data-copy]');
    if (cp) { const o = cur.output[cp.dataset.copy]; const t = [o.title, o.caption || o.description, (o.hashtags || o.tags || []).join(' ')].filter(Boolean).join('\n\n'); await navigator.clipboard.writeText(t); toast('Copied'); }
    if (e.target.id === 'cancel' && await confirmBox('Cancel this production? Running jobs are stopped. Files are kept.', 'Cancel production')) { await api.post(`/api/productions/${id}/action/cancel`); detail(el, id); }
    if (e.target.closest('#up')) {
      const files = el.querySelector('#af').files; if (!files.length) return toast('Choose files first');
      for (const f of files) { try { await api.upload(`/api/productions/${id}/assets`, f); toast(`Uploaded ${f.name}`, 'ok'); } catch (er) { toast(`${f.name}: ${er.message}`, 'err'); } }
      detail(el, id, cur.id);
    }
  };
  el.onsubmit = async (e) => { if (e.target.id === 'lic') { e.preventDefault(); await act(null, () => api.post(`/api/productions/${id}/music-licence`, { text: e.target.text.value }), 'Licence note saved'); } };
}

export default {
  title: 'Workflow Board', sub: 'Research → Topic → Fact check → Script → Visuals → Assets → Voice → Edit → QC → Preview → Approval → Publishing prep',
  async render(el, params, ctx) {
    if (params[0]) return detail(el, +params[0]);
    ctx.setActions(html`<button class="btn primary" id="np">${icon('plus')} New production (from fresh research)</button>`);
    ctx.actionsEl.querySelector('#np').onclick = async (e) => { const r = await act(e.currentTarget, () => api.post('/api/productions', {}), 'Production started — research is queued'); location.hash = `#/workflow/${r.id}`; };
    el.innerHTML = String(list(await api.get('/api/productions')));
  },
  pollMs: 4000,
  async poll(el, params) {
    if (params[0]) { if (!el.querySelector('input:focus') && !(el.querySelector('#af') || {}).files?.length) await detail(el, +params[0], +el.dataset.sel || undefined); }
    else el.innerHTML = String(list(await api.get('/api/productions')));
  },
};
