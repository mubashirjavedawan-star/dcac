import { api } from '../api.js';
import { html, icon, badge, fmt, act, toast, emptyState, jsonView } from '../ui.js';

function body(a) {
  const p = a.payload || {};
  if (a.kind === 'topic') {
    return html`<div class="small muted" style="margin-bottom:8px">Choose ONE topic to approve:</div>${(p.candidates || []).map((c, i) => html`
      <label class="card flat row" style="margin-bottom:8px;cursor:pointer;align-items:flex-start"><input type="radio" name="sel-${a.id}" value="${i}" style="width:auto;margin-top:4px" ${i === 0 ? 'checked' : ''}>
      <div class="grow"><b>${c.title}</b> <span class="score">${c.total_score ?? '—'}</span><div class="small muted">${c.explanation || c.summary || ''}</div>
      ${c.url ? html`<a class="small" href="${c.url}" target="_blank" rel="noopener noreferrer">${icon('link')} ${c.source || 'source'}</a>` : ''}</div></label>`)}`;
  }
  if (a.kind === 'script' && p.script) {
    const s = p.script;
    return html`<div class="grid g2"><div class="card flat"><div class="small dim">Hook</div><div class="urdu" dir="rtl">${s.hook}</div>
      ${(s.scenes || []).map((sc, i) => html`<div style="margin-top:10px"><div class="small dim">Scene ${i + 1} — ${sc.on_screen_text}</div><div class="urdu" dir="rtl">${sc.narration}</div></div>`)}
      <div class="small dim" style="margin-top:10px">CTA</div><div class="urdu" dir="rtl">${s.cta}</div><div class="small dim" style="margin-top:8px">${s.word_count} words · ~${s.estimated_seconds}s</div></div>
      <div class="card flat"><div class="small dim">Fact check</div><div style="margin:6px 0">${badge(p.fact_check?.verdict === 'approved' ? 'approved' : 'pending', p.fact_check?.verdict || 'n/a')} ${p.fact_check?.summary || ''}</div>
      ${(p.fact_check?.claims || []).map((c) => html`<div class="small" style="margin-top:6px">${badge(c.status === 'verified' ? 'completed' : 'pending', c.status)} ${c.claim}</div>`)}</div></div>`;
  }
  if (a.kind === 'visual_plan' && p.visual_plan) {
    const v = p.visual_plan;
    return html`<div class="small muted">${v.style} · Music: ${v.music} · by ${v.provider}</div><table class="table" style="margin-top:8px"><thead><tr><th>#</th><th>Shot</th><th>Source</th><th>Duration</th></tr></thead><tbody>
      ${(v.scenes || []).map((s) => html`<tr><td>${s.scene}</td><td>${s.shot}<div class="small dim">${(s.search_terms || []).join(', ')}</div></td><td class="small">${s.source}</td><td>${s.duration}s</td></tr>`)}</tbody></table>
      <div class="notice info small" style="margin-top:8px">${icon('info')}Approving lets the workflow continue to asset collection. Nothing is rendered or downloaded automatically.</div>`;
  }
  if (a.kind === 'final_video') {
    return html`<video controls src="${p.video_url}"></video>${p.qc?.checks ? html`<div class="row wrap" style="margin-top:10px">${p.qc.checks.map((c) => badge(c.ok ? 'passed' : 'failed', `${c.check}: ${c.value}`))}</div>` : ''}`;
  }
  if (a.kind === 'publishing' && p.publishing) {
    const o = p.publishing;
    return html`<div class="notice info small">${icon('info')}Approving only marks the metadata as ready — nothing is uploaded or published.</div><div class="grid g3">${['tiktok', 'youtube', 'instagram'].map((k) => html`<div class="card flat"><b style="text-transform:capitalize">${k}</b>
      <div dir="auto" style="white-space:pre-wrap;margin-top:6px">${o[k]?.title ? o[k].title + '\n\n' : ''}${o[k]?.caption || o[k]?.description || ''}</div><div class="small dim" style="margin-top:6px">${(o[k]?.hashtags || o[k]?.tags || []).join(' ')}</div></div>`)}</div>`;
  }
  return jsonView(p);
}

function card(a) {
  return html`<div class="card" style="margin-bottom:16px" data-ap="${a.id}"><h3>${icon('shield')} ${a.title} <span class="badge b-purple plain">${a.kind.replace('_', ' ')}</span>
    <span class="right small dim"><a href="#/workflow/${a.production_id}">Production #${a.production_id}: ${a.production_title || ''}</a> · ${fmt.ago(a.created_at)}</span></h3>
    ${body(a)}<hr><div class="row wrap"><input class="grow" placeholder="Note / requested changes (recorded with your decision)" data-note style="min-width:260px">
    <button class="btn ok" data-d="approved">${icon('check')} Approve</button><button class="btn" data-d="changes_requested">${icon('refresh')} Request changes</button><button class="btn danger" data-d="rejected">${icon('x')} Reject</button></div></div>`;
}

async function draw(el, tab) {
  if (tab === 'history') {
    const all = (await api.get('/api/approvals?status=all')).filter((a) => a.status !== 'pending');
    el.querySelector('#b').innerHTML = String(all.length ? html`<div class="card"><table class="table"><thead><tr><th>Decided</th><th>Approval</th><th>Production</th><th>Decision</th><th>Note</th></tr></thead><tbody>
      ${all.map((a) => html`<tr><td class="small">${fmt.date(a.decided_at)}</td><td>${a.title}</td><td><a href="#/workflow/${a.production_id}">#${a.production_id}</a></td><td>${badge(a.status)}</td><td class="small muted">${a.decision_note || ''}</td></tr>`)}</tbody></table></div>` : emptyState('No decisions yet'));
    return;
  }
  const list = await api.get('/api/approvals?status=pending');
  el.querySelector('#b').innerHTML = list.length ? list.map((a) => String(card(a))).join('') : String(emptyState('Nothing is waiting for your approval.', 'check'));
}

export default {
  title: 'Approval Center', sub: 'Topic, script, visual plan, final video and publishing prep all need your explicit decision',
  async render(el, params) {
    const tab = params[0] === 'history' ? 'history' : 'pending';
    el.innerHTML = String(html`<div class="tabs"><a href="#/approvals" class="${tab === 'pending' ? 'on' : ''}">Pending</a><a href="#/approvals/history" class="${tab === 'history' ? 'on' : ''}">Decision history</a></div><div id="b"></div>`);
    await draw(el, tab);
    el.onclick = async (e) => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      const c = b.closest('[data-ap]'); const id = +c.dataset.ap;
      const note = c.querySelector('[data-note]').value.trim();
      const sel = c.querySelector(`input[name="sel-${id}"]:checked`);
      if (b.dataset.d !== 'approved' && !note) return toast('Please add a note explaining the rejection or the changes you want', 'err');
      await act(b, () => api.post(`/api/approvals/${id}`, { decision: b.dataset.d, note: note || null, selection: sel ? +sel.value : null }), 'Decision recorded');
      draw(el, tab);
    };
  },
};
