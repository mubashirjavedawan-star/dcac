import { api } from '../api.js';
import { html, icon, badge, fmt, act, emptyState, modal, formData, barChart, donut, confirmBox } from '../ui.js';

const CATS = ['Claude subscription', 'AI services', 'Voice generation', 'Video tools', 'Software', 'Stock footage', 'Music licence', 'Hardware', 'Other'];
const money = (obj, c) => (obj && obj[c] !== undefined && obj[c] !== null ? fmt.money(obj[c], c) : null);

function subForm(s = {}) {
  return html`<h2>${s.id ? 'Edit subscription' : 'Add subscription'}</h2><form id="sf">
    <div class="field"><label class="f">Name</label><input name="name" value="${s.name || ''}" placeholder="Claude Pro" required></div>
    <div class="grid g2"><div class="field"><label class="f">Category</label><select name="category">${CATS.map((c) => html`<option ${c === s.category ? 'selected' : ''}>${c}</option>`)}</select></div>
    <div class="field"><label class="f">Platform</label><select name="platform">${['all', 'tiktok', 'youtube', 'instagram'].map((p) => html`<option ${p === (s.platform || 'all') ? 'selected' : ''}>${p}</option>`)}</select></div>
    <div class="field"><label class="f">Price</label><input name="price" type="number" step="0.01" min="0" value="${s.price ?? ''}" required></div>
    <div class="field"><label class="f">Currency</label><input name="currency" value="${s.currency || 'USD'}" maxlength="3"></div>
    <div class="field"><label class="f">Billing cycle</label><select name="billing_cycle">${['monthly', 'yearly', 'quarterly', 'weekly'].map((c) => html`<option ${c === (s.billing_cycle || 'monthly') ? 'selected' : ''}>${c}</option>`)}</select></div>
    <div class="field"><label class="f">Status</label><select name="status">${['active', 'cancelled'].map((c) => html`<option ${c === (s.status || 'active') ? 'selected' : ''}>${c}</option>`)}</select></div>
    <div class="field"><label class="f">Renewal date</label><input name="renewal_date" type="date" value="${s.renewal_date || ''}"></div>
    <div class="field"><label class="f">Started</label><input name="started_at" type="date" value="${(s.started_at || '').slice(0, 10)}"></div></div>
    <div class="field"><label class="f">Notes</label><input name="notes" value="${s.notes || ''}"></div>
    <div class="row end"><button class="btn" type="button" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`;
}
function expForm(prods) {
  return html`<h2>Add expense</h2><form id="ef">
    <div class="field"><label class="f">Description</label><input name="description" required placeholder="Stock clip licence"></div>
    <div class="grid g2"><div class="field"><label class="f">Date</label><input name="date" type="date" value="${new Date().toLocaleDateString('en-CA')}" required></div>
    <div class="field"><label class="f">Category</label><select name="category">${CATS.map((c) => html`<option>${c}</option>`)}</select></div>
    <div class="field"><label class="f">Amount</label><input name="amount" type="number" step="0.01" min="0" required></div>
    <div class="field"><label class="f">Currency</label><input name="currency" value="USD" maxlength="3"></div>
    <div class="field"><label class="f">Production (cost per video)</label><select name="production_id"><option value="">—</option>${prods.map((p) => html`<option value="${p.id}">#${p.id} ${p.title}</option>`)}</select></div>
    <div class="field"><label class="f">Platform</label><select name="platform"><option value="">all</option><option>tiktok</option><option>youtube</option><option>instagram</option></select></div></div>
    <div class="field"><label class="f">Notes</label><input name="notes"></div>
    <div class="row end"><button class="btn" type="button" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`;
}

function view(r) {
  const c = r.currency;
  const others = r.currencies.filter((x) => x !== c && (r.monthly_total[x] || r.total_one_time_all_time[x]));
  const st = (l, v, h = '', ic = 'wallet') => html`<div class="card stat"><div class="ico">${icon(ic)}</div><div class="label">${l}</div><div class="value" style="font-size:22px">${v ?? html`<span class="nodata">No data</span>`}</div><div class="hint">${h}</div></div>`;
  const cats = Object.entries(r.by_category[c] || {});
  return html`
    ${r.reminders.length ? html`<div class="notice warn">${icon('clock')}<div><b>Renewal reminders:</b> ${r.reminders.map((x) => `${x.name} — ${x.days < 0 ? 'overdue' : x.days === 0 ? 'today' : `in ${x.days} day(s)`} (${x.date}, ${fmt.money(x.price, x.currency)})`).join(' · ')}</div></div>` : ''}
    ${others.length ? html`<div class="notice info">${icon('info')}<div>You also have costs in ${others.join(', ')}: monthly ${others.map((x) => fmt.money(r.monthly_total[x], x)).join(', ')}. Totals are never converted between currencies.</div></div>` : ''}
    <div class="grid g4">${st('Total monthly expenses', money(r.monthly_total, c), 'Subscriptions + this month\u2019s one-time')}${st('Annual subscriptions', money(r.annual_subscriptions, c), 'Active subscriptions × 12', 'cal')}
      ${st('Cost per video (this month)', r.cost_per_video[c] === null ? html`<span class="nodata">No videos yet</span>` : fmt.money(r.cost_per_video[c], c), `${r.videos_this_month} video(s) rendered this month`, 'film')}
      ${st('Total production cost (all time)', money(r.total_one_time_all_time, c), `One-time expenses · ${r.videos_all_time} video(s) all time`, 'zap')}</div>
    <div class="grid g3" style="margin-top:16px"><div class="card span2"><h3>${icon('chart')} Monthly comparison (${c})</h3>${barChart(r.months.map((m) => ({ label: m.month.slice(2), values: [{ name: 'Subscriptions', v: m.subscriptions[c] || 0 }, { name: 'One-time', v: m.one_time[c] || 0 }] })), { stacked: true })}</div>
      <div class="card"><h3>${icon('wallet')} Breakdown this month</h3>${donut(cats.map(([k, v]) => ({ name: k, v, label: fmt.money(v, c) })), { center: money(r.monthly_total, c) || '' })}</div></div>
    <div class="grid g3" style="margin-top:16px"><div class="card"><h3>Cost per platform (this month)</h3>${['tiktok', 'youtube', 'instagram'].map((p) => html`<div class="row" style="padding:8px 0;border-bottom:1px solid #1a1a23"><span class="grow" style="text-transform:capitalize">${p}</span><b>${fmt.money((r.per_platform[c] || {})[p] || 0, c)}</b></div>`)}<div class="small dim" style="margin-top:8px">${r.notes[1]}</div></div>
      <div class="card span2"><h3>${icon('film')} Production costs <span class="right small dim">direct expenses linked to each video</span></h3>${r.productions.length ? html`<table class="table"><tbody>${r.productions.slice(0, 8).map((p) => html`<tr><td><a href="#/workflow/${p.id}">#${p.id}</a> ${p.title}</td><td class="num">${Object.entries(p.direct_costs).map(([k, v]) => fmt.money(v, k)).join(' + ') || html`<span class="dim">no direct costs</span>`}</td></tr>`)}</tbody></table>` : emptyState('No productions yet')}</div></div>
    <div class="card" style="margin-top:16px"><h3>${icon('refresh')} Subscriptions <span class="right"><button class="btn sm primary" id="addsub">${icon('plus')} Add subscription</button></span></h3>
      ${r.subscriptions.length ? html`<div class="tbl-wrap"><table class="table"><thead><tr><th>Name</th><th>Category</th><th class="num">Price</th><th>Cycle</th><th class="num">Monthly equiv.</th><th>Next renewal</th><th>Platform</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.subscriptions.map((s) => html`<tr><td><b>${s.name}</b><div class="small dim">${s.notes || ''}</div></td><td class="small">${s.category}</td><td class="num">${fmt.money(s.price, s.currency)}</td><td>${s.billing_cycle}</td><td class="num">${fmt.money(s.monthly_equivalent, s.currency)}</td><td class="small">${s.next_renewal || '—'}</td><td class="small">${s.platform}</td><td>${badge(s.status)}</td>
        <td><div class="row"><button class="btn sm" data-es="${s.id}">Edit</button><button class="btn ghost sm" data-ds="${s.id}">${icon('trash')}</button></div></td></tr>`)}</tbody></table></div>` : emptyState('No subscriptions yet — add your Claude subscription and other tools.', 'wallet')}</div>
    <div class="card" style="margin-top:16px"><h3>${icon('list')} One-time expenses <span class="right"><button class="btn sm primary" id="addexp">${icon('plus')} Add expense</button></span></h3>
      ${r.expenses.length ? html`<div class="tbl-wrap"><table class="table"><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Production</th><th>Platform</th><th class="num">Amount</th><th></th></tr></thead><tbody>
      ${r.expenses.map((e) => html`<tr><td class="small">${e.date}</td><td>${e.description}<div class="small dim">${e.notes || ''}</div></td><td class="small">${e.category}</td><td>${e.production_id ? html`<a href="#/workflow/${e.production_id}">#${e.production_id}</a>` : '—'}</td><td class="small">${e.platform || 'all'}</td><td class="num">${fmt.money(e.amount, e.currency)}</td><td><button class="btn ghost sm" data-de="${e.id}">${icon('trash')}</button></td></tr>`)}</tbody></table></div>` : emptyState('No one-time expenses recorded.')}</div>
    <div class="small dim" style="margin-top:12px">${r.notes.join(' ')}</div>`;
}

export default {
  title: 'Subscriptions & Costs', sub: 'Your own records — prices are what you enter, nothing is pulled from billing accounts',
  async render(el) {
    let r;
    const draw = async () => { r = await api.get('/api/expenses'); el.innerHTML = String(view(r)); };
    await draw();
    const subModal = (s) => modal(subForm(s), (m, close) => (m.querySelector('#sf').onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target); d.price = +d.price; d.currency = (d.currency || 'USD').toUpperCase();
      await act(e.target.querySelector('.primary'), () => (s && s.id ? api.put(`/api/subscriptions/${s.id}`, d) : api.post('/api/subscriptions', d)), 'Saved'); close(); draw();
    }));
    el.onclick = async (e) => {
      const g = (a) => e.target.closest(a);
      if (g('#addsub')) subModal();
      if (g('[data-es]')) subModal(r.subscriptions.find((s) => s.id === +g('[data-es]').dataset.es));
      if (g('[data-ds]') && await confirmBox('Delete this subscription and its history from cost calculations? (Mark it “cancelled” instead to keep history.)', 'Delete')) { await api.del(`/api/subscriptions/${g('[data-ds]').dataset.ds}`); draw(); }
      if (g('[data-de]') && await confirmBox('Delete this expense?', 'Delete')) { await api.del(`/api/expenses/${g('[data-de]').dataset.de}`); draw(); }
      if (g('#addexp')) {
        const prods = await api.get('/api/productions');
        modal(expForm(prods), (m, close) => (m.querySelector('#ef').onsubmit = async (ev) => {
          ev.preventDefault(); const d = formData(ev.target); d.amount = +d.amount; d.production_id = d.production_id ? +d.production_id : null; d.currency = (d.currency || 'USD').toUpperCase();
          await act(ev.target.querySelector('.primary'), () => api.post('/api/expenses', d), 'Expense added'); close(); draw();
        }));
      }
    };
  },
};
