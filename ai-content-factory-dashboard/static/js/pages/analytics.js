import { api } from '../api.js';
import { html, icon, badge, fmt, act, toast, emptyState, val, lineChart, barChart, formData } from '../ui.js';

const PF = ['tiktok', 'youtube', 'instagram'];
const NAME = { tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram' };
const stat = (l, v, ic) => html`<div class="card stat"><div class="ico">${icon(ic)}</div><div class="label">${l}</div><div class="value">${v}</div></div>`;

function overview(r) {
  const nd = r.has_data ? 'No data' : 'Not connected';
  return html`${!r.has_data ? html`<div class="notice warn">${icon('info')}<div>No social data yet. Connect YouTube (official API) or add metrics manually / by CSV on each platform tab. Numbers are never estimated.</div></div>` : ''}
    <div class="grid g4">${stat('Total views', val(r.views, fmt.n, nd), 'eye')}${stat('Likes', val(r.likes, fmt.n, nd), 'heart')}${stat('Comments', val(r.comments, fmt.n, nd), 'msg')}${stat('Followers & subscribers', val(r.followers, fmt.n, nd), 'users')}</div>
    <div class="grid g2" style="margin-top:16px"><div class="card"><h3>${icon('chart')} Platform comparison</h3>${barChart(PF.filter((p) => r.platforms[p].views !== null || r.platforms[p].likes !== null).map((p) => ({ label: NAME[p], values: [{ name: 'Views', v: r.platforms[p].views || 0 }, { name: 'Likes', v: r.platforms[p].likes || 0 }, { name: 'Comments', v: r.platforms[p].comments || 0 }, { name: 'Shares', v: r.platforms[p].shares || 0 }] })))}</div>
    <div class="card"><h3>${icon('users')} Follower growth</h3>${(() => {
      const dates = [...new Set(PF.flatMap((p) => r.growth[p].map((g) => g.date)))].sort();
      return lineChart(PF.map((p) => ({ name: NAME[p], values: dates.map((d) => { const g = r.growth[p].find((x) => x.date === d); return g ? g.followers : null; }) })), { labels: dates.map((d) => d.slice(5)) });
    })()}</div></div>
    <div class="card" style="margin-top:16px"><h3>Platforms</h3><table class="table"><thead><tr><th>Platform</th><th>Connection</th><th class="num">Views</th><th class="num">Likes</th><th class="num">Comments</th><th class="num">Shares</th><th class="num">Followers</th><th class="num">Engagement</th><th>Source</th></tr></thead><tbody>
      ${PF.map((p) => { const s = r.platforms[p]; return html`<tr><td><a href="#/analytics/${p}"><b>${NAME[p]}</b></a></td><td>${badge(s.status.api === 'connected' ? 'connected' : 'not_connected', s.status.api === 'connected' ? 'API' : 'Not connected')}</td>
        <td class="num">${val(s.views)}</td><td class="num">${val(s.likes)}</td><td class="num">${val(s.comments)}</td><td class="num">${val(s.shares)}</td><td class="num">${val(s.followers)}</td><td class="num">${val(s.engagement_rate, (v) => v + '%')}</td><td class="small dim">${s.sources.join(', ') || '—'}</td></tr>`; })}</tbody></table></div>`;
}

function growthRows(g) {
  const rows = [];
  for (let i = 1; i < g.length; i++) rows.push({ date: g[i].date, followers: g[i].followers !== null && g[i - 1].followers !== null ? g[i].followers - g[i - 1].followers : null, views: g[i].total_views !== null && g[i - 1].total_views !== null ? g[i].total_views - g[i - 1].total_views : null });
  return rows.reverse().slice(0, 14);
}

function platform(p, r) {
  const s = r.summary, st = s.status;
  const weekly = (() => { if (r.growth.length < 2) return null; const last = r.growth[r.growth.length - 1]; const wk = r.growth.filter((g) => (new Date(last.date) - new Date(g.date)) / 864e5 >= 7).pop(); return wk && last.followers !== null && wk.followers !== null ? last.followers - wk.followers : null; })();
  return html`<div class="notice ${st.api === 'connected' ? 'ok' : 'warn'}">${icon(st.api === 'connected' ? 'check' : 'info')}<div><b>${st.api === 'connected' ? 'Official API connected' : 'Not connected'}</b> — ${st.requirements}${st.last_sync ? html` Last sync ${fmt.date(st.last_sync)}.` : ''}</div>
      ${p === 'youtube' ? html`<button class="btn sm" id="sync" style="margin-left:auto">${icon('refresh')} Sync now</button>` : ''}</div>
    <div class="grid g6">${stat('Views', val(s.views), 'eye')}${stat('Likes', val(s.likes), 'heart')}${stat('Comments', val(s.comments), 'msg')}${stat('Shares', val(s.shares), 'share')}${stat(p === 'youtube' ? 'Subscribers' : 'Followers', val(s.followers), 'users')}${stat('Engagement rate', val(s.engagement_rate, (v) => v + '%'), 'zap')}</div>
    <div class="grid g3" style="margin-top:16px"><div class="card span2"><h3>${icon('chart')} Growth (last 90 days)</h3>${lineChart([{ name: 'Followers', values: r.growth.map((g) => g.followers) }, { name: 'Total views', values: r.growth.map((g) => g.total_views), color: '#38bdf8' }], { labels: r.growth.map((g) => g.date.slice(5)) })}</div>
      <div class="card"><h3>Daily & weekly growth</h3><dl class="kv"><dt>Reach</dt><dd>${val(s.reach)}</dd><dt>Videos tracked</dt><dd>${s.videos}</dd><dt>Followers, last 7 days</dt><dd>${val(weekly, (v) => (v >= 0 ? '+' : '') + fmt.n(v))}</dd></dl>
        <hr>${growthRows(r.growth).length ? html`<table class="table"><thead><tr><th>Date</th><th class="num">Δ followers</th><th class="num">Δ views</th></tr></thead><tbody>${growthRows(r.growth).map((g) => html`<tr><td>${g.date}</td><td class="num">${val(g.followers)}</td><td class="num">${val(g.views)}</td></tr>`)}</tbody></table>` : html`<div class="small dim">Add account snapshots on at least two days to see daily growth.</div>`}</div></div>
    <div class="card" style="margin-top:16px"><h3>${icon('film')} Video-by-video performance</h3>${r.videos.length ? html`<div class="tbl-wrap"><table class="table"><thead><tr><th>Video</th><th>Published</th><th class="num">Views</th><th class="num">Likes</th><th class="num">Comments</th><th class="num">Shares</th><th class="num">Eng.</th><th>Production</th><th>Source</th><th></th></tr></thead><tbody>
      ${r.videos.map((v) => html`<tr><td><b>${v.title || '—'}</b><div class="small"><a href="${v.video_ref.startsWith('http') ? v.video_ref : '#'}" target="_blank" rel="noopener noreferrer">${v.video_ref}</a></div></td><td class="small">${fmt.day(v.published_at)}</td>
        <td class="num">${val(v.views)}</td><td class="num">${val(v.likes)}</td><td class="num">${val(v.comments)}</td><td class="num">${val(v.shares)}</td><td class="num">${v.views ? (100 * ((v.likes || 0) + (v.comments || 0) + (v.shares || 0)) / v.views).toFixed(1) + '%' : '—'}</td>
        <td>${v.production_id ? html`<a href="#/workflow/${v.production_id}">#${v.production_id}</a>` : '—'}</td><td class="small dim">${v.source} · ${fmt.ago(v.captured_at)}</td><td><button class="btn ghost sm" data-delv="${v.id}">${icon('trash')}</button></td></tr>`)}</tbody></table></div>` : emptyState('No videos recorded for this platform yet.', 'film')}</div>
    <div class="grid g3" style="margin-top:16px">
      <div class="card"><h3>${icon('plus')} Add video metrics</h3><form id="vf"><input type="hidden" name="platform" value="${p}">
        <div class="field"><input name="video_ref" placeholder="Video URL or ID" required></div><div class="field"><input name="title" placeholder="Title"></div>
        <div class="grid g2"><div class="field"><input name="views" type="number" min="0" placeholder="Views"></div><div class="field"><input name="likes" type="number" min="0" placeholder="Likes"></div>
        <div class="field"><input name="comments" type="number" min="0" placeholder="Comments"></div><div class="field"><input name="shares" type="number" min="0" placeholder="Shares"></div>
        <div class="field"><input name="reach" type="number" min="0" placeholder="Reach"></div><div class="field"><input name="production_id" type="number" min="1" placeholder="Production # (optional)"></div></div>
        <div class="field"><label class="f">Published</label><input name="published_at" type="date"></div><button class="btn primary">Save snapshot</button></form></div>
      <div class="card"><h3>${icon('users')} Add account snapshot</h3><form id="af"><input type="hidden" name="platform" value="${p}">
        <div class="field"><label class="f">Date</label><input name="date" type="date" value="${new Date().toLocaleDateString('en-CA')}"></div>
        <div class="grid g2"><div class="field"><input name="followers" type="number" min="0" placeholder="${p === 'youtube' ? 'Subscribers' : 'Followers'}"></div><div class="field"><input name="total_views" type="number" min="0" placeholder="Total views"></div>
        <div class="field"><input name="total_likes" type="number" min="0" placeholder="Total likes"></div><div class="field"><input name="reach" type="number" min="0" placeholder="Reach"></div></div>
        <button class="btn primary">Save snapshot</button></form></div>
      <div class="card"><h3>${icon('upload')} CSV import</h3><div class="small muted">Videos CSV columns:<div class="mono">platform,video_ref,title,published_at,views,likes,comments,shares,reach,production_id</div>
        Account CSV columns:<div class="mono">platform,date,followers,total_views,total_likes,total_comments,total_shares,reach</div></div>
        <div class="field" style="margin-top:10px"><select id="kind"><option value="videos">Videos CSV</option><option value="account">Account CSV</option></select></div>
        <div class="field"><input type="file" id="csv" accept=".csv,text/csv"></div><button class="btn" id="imp">${icon('upload')} Import</button></div></div>`;
}

export default {
  title: 'Social Analytics', sub: 'Official APIs, manual entry and CSV imports — never invented numbers',
  async render(el, params) {
    const tab = PF.includes(params[0]) ? params[0] : 'overview';
    el.innerHTML = String(html`<div class="tabs"><a href="#/analytics" class="${tab === 'overview' ? 'on' : ''}">All platforms</a>${PF.map((p) => html`<a href="#/analytics/${p}" class="${tab === p ? 'on' : ''}">${NAME[p]}</a>`)}</div><div id="b"></div>`);
    const draw = async () => { el.querySelector('#b').innerHTML = String(tab === 'overview' ? overview(await api.get('/api/analytics')) : platform(tab, await api.get(`/api/analytics/${tab}`))); };
    await draw();
    el.onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      await act(e.target.querySelector('button'), () => api.post(e.target.id === 'vf' ? '/api/analytics/video' : '/api/analytics/account', d), 'Saved'); draw();
    };
    el.onclick = async (e) => {
      if (e.target.closest('#sync')) { const r = await act(e.target.closest('#sync'), () => api.post('/api/analytics/sync/youtube')); toast(`Synced ${r.videos} videos from ${r.channel}`, 'ok'); draw(); }
      if (e.target.closest('#imp')) { const f = el.querySelector('#csv').files[0]; if (!f) return toast('Choose a CSV file'); const r = await act(e.target.closest('#imp'), () => api.upload(`/api/analytics/import/${el.querySelector('#kind').value}`, f)); toast(`Imported ${r.imported} rows${r.errors.length ? `, ${r.errors.length} errors: ${r.errors.slice(0, 3).join('; ')}` : ''}`, r.errors.length ? 'err' : 'ok'); draw(); }
      const dv = e.target.closest('[data-delv]'); if (dv && confirm('Delete this metrics snapshot?')) { await api.del(`/api/analytics/video/${dv.dataset.delv}`); draw(); }
    };
  },
};
