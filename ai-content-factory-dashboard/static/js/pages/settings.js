import { api } from '../api.js';
import { html, icon, badge, fmt, act, toast, esc, raw } from '../ui.js';

const TABS = [
  ['general', 'General'], ['brand', 'Brand'], ['content', 'Content preferences'], ['language', 'Language'], ['video', 'Video'],
  ['agents', 'Agents'], ['research', 'Research'], ['schedule', 'Schedule'], ['subscriptions', 'Subscriptions'],
  ['storage', 'Storage'], ['backup', 'Backup'], ['integrations', 'Integrations'], ['llm', 'Claude'],
];
const OPTIONS = {
  'llm.provider': ['auto', 'claude_code', 'anthropic_api', 'none'], 'llm.effort': ['low', 'medium', 'high', 'xhigh', 'max'],
  'research.frequency': ['daily', 'manual'], 'video.transition': ['fade', 'fadeblack', 'dissolve', 'smoothleft', 'slideleft', 'circleopen', 'wipeup'],
  'video.preset': ['veryfast', 'faster', 'fast', 'medium', 'slow'], 'language.primary': ['ur', 'en'], 'language.secondary': ['en', 'ur', ''],
  'integrations.voice.provider': ['manual', 'command'],
};
const HELP = {
  'llm.provider': 'auto = Claude Code CLI if installed, otherwise the Anthropic API (if configured). Your Claude subscription powers the CLI; API access is separate.',
  'llm.claude_code_path': 'Leave blank to find `claude` on PATH. On Windows e.g. C:\\Users\\DELL\\AppData\\Roaming\\npm\\claude.cmd',
  'llm.api_model': 'Only used with the anthropic_api provider (pip install anthropic, set ANTHROPIC_API_KEY or run `ant auth login`).',
  'llm.allow_web_search': 'Lets Claude Code use web search during research/fact checks (uses your Claude usage).',
  'integrations.youtube.api_key': 'Google Cloud Console → enable YouTube Data API v3 → Credentials → API key. Stored only in your local database.',
  'integrations.voice.command': 'Optional local TTS command. {text} = text file, {out} = output .wav. Example: piper --model ur_PK.onnx --output_file {out} < {text}',
  'video.caption_font': 'Must be installed on Windows for Urdu captions, e.g. "Noto Nastaliq Urdu" (Google Fonts, free) or "Jameel Noori Nastaleeq".',
  'research.rss_feeds': 'Public RSS feeds only. One URL per line.', 'schedule.automation_enabled': 'Paused by default. Turn on to run research and production daily.',
};
const label = (k) => k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

function field(path, v) {
  const key = path.split('.').pop();
  const help = HELP[path] ? html`<div class="small dim" style="margin-top:4px">${HELP[path]}</div>` : '';
  if (typeof v === 'boolean') return html`<div class="field row"><label class="toggle"><input type="checkbox" data-path="${path}" data-t="bool" ${v ? 'checked' : ''}><span></span></label><span>${label(key)}</span></div>${help}`;
  if (Array.isArray(v)) {
    const nums = v.every((x) => typeof x === 'number');
    return html`<div class="field"><label class="f">${label(key)} ${nums ? '(comma separated)' : '(one per line)'}</label><textarea data-path="${path}" data-t="${nums ? 'numlist' : 'list'}" rows="${Math.min(8, Math.max(2, v.length + 1))}" dir="auto">${nums ? v.join(', ') : v.join('\n')}</textarea>${help}</div>`;
  }
  if (v && typeof v === 'object') return html`<fieldset style="border:1px solid var(--line);border-radius:12px;padding:12px 14px 2px;margin:0 0 14px"><legend class="small muted" style="padding:0 6px">${label(key)}</legend>${Object.entries(v).map(([k, x]) => field(`${path}.${k}`, x))}</fieldset>`;
  if (typeof v === 'number') return html`<div class="field"><label class="f">${label(key)}</label><input type="number" step="any" data-path="${path}" data-t="num" value="${v}">${help}</div>`;
  if (OPTIONS[path]) return html`<div class="field"><label class="f">${label(key)}</label><select data-path="${path}" data-t="str">${OPTIONS[path].map((o) => html`<option ${o === v ? 'selected' : ''}>${o}</option>`)}</select>${help}</div>`;
  const secret = /api_key|token|secret/.test(key);
  const long = (v || '').length > 70;
  return html`<div class="field"><label class="f">${label(key)}</label>${long ? html`<textarea data-path="${path}" data-t="str" dir="auto">${v}</textarea>` : html`<input type="${secret ? 'password' : /color/.test(key) ? 'color' : 'text'}" data-path="${path}" data-t="str" value="${v ?? ''}" dir="auto" autocomplete="off">`}${help}</div>`;
}

function collect(form, section) {
  const out = {};
  form.querySelectorAll('[data-path]').forEach((el) => {
    const parts = el.dataset.path.split('.').slice(1);
    let v;
    switch (el.dataset.t) {
      case 'bool': v = el.checked; break;
      case 'num': v = el.value === '' ? null : Number(el.value); break;
      case 'list': v = el.value.split('\n').map((s) => s.trim()).filter(Boolean); break;
      case 'numlist': v = el.value.split(',').map((s) => s.trim()).filter(Boolean).map(Number); break;
      default: v = el.value;
    }
    let node = out;
    parts.slice(0, -1).forEach((p) => (node = node[p] = node[p] || {}));
    node[parts[parts.length - 1]] = v;
  });
  return out;
}

async function agentsTab(el, s) {
  const r = await api.get('/api/agents');
  el.innerHTML = String(html`<div class="grid g2"><div class="card"><h3>${icon('bot')} Agents</h3><table class="table"><tbody>${r.agents.map((a) => html`<tr><td><b>${a.name}</b><div class="small dim">${a.role}</div></td><td>${badge(a.status)}</td>
      <td><label class="toggle"><input type="checkbox" data-agent="${a.key}" ${a.enabled ? 'checked' : ''}><span></span></label></td><td><a class="btn sm" href="#/agents/${a.key}">Instructions & settings</a></td></tr>`)}</tbody></table></div>
    <div class="card"><h3>${icon('zap')} Shared Claude behaviour</h3><p class="small muted">Each agent's own instructions and JSON settings are edited in the Agent Control Center. Model, effort and timeout for all agents are on the <a href="#/settings/llm">Claude</a> tab.</p>
    <dl class="kv small"><dt>Provider</dt><dd>${s.llm.provider}</dd><dt>Effort</dt><dd>${s.llm.effort}</dd><dt>Timeout</dt><dd>${s.llm.timeout_seconds}s</dd></dl></div></div>`);
  el.querySelectorAll('[data-agent]').forEach((c) => (c.onchange = async () => { await api.put(`/api/agents/${c.dataset.agent}`, { enabled: c.checked }); toast('Saved', 'ok'); }));
}

async function systemCard() {
  const s = await api.get('/api/system');
  return html`<div class="card" style="margin-top:16px"><h3>${icon('db')} System</h3><dl class="kv small">
    <dt>Claude</dt><dd>${s.llm.available ? badge('connected', s.llm.provider) : badge('error', 'unavailable')} ${s.llm.detail}</dd>
    <dt>Claude Code CLI</dt><dd>${s.llm.claude_code ? (s.llm.claude_code.installed ? `${s.llm.claude_code.version || 'installed'} — ${s.llm.claude_code.path}` : 'not found') : '—'}</dd>
    <dt>Anthropic API</dt><dd>${s.llm.anthropic_api ? s.llm.anthropic_api.detail : '—'}</dd>
    <dt>FFmpeg</dt><dd>${s.video_tools.available ? s.video_tools.version : badge('error', 'not found')}</dd>
    <dt>Database</dt><dd class="mono">${s.db}</dd><dt>Productions folder</dt><dd class="mono">${s.productions_dir}</dd>
    <dt>Job worker</dt><dd>${s.worker_alive ? badge('active', 'running') : badge('error', 'stopped')}</dd></dl></div>`;
}

export default {
  title: 'Settings', sub: 'Everything is stored locally in your SQLite database',
  async render(el, params) {
    const tab = TABS.some((t) => t[0] === params[0]) ? params[0] : 'general';
    const s = (await api.get('/api/settings')).settings;
    el.innerHTML = String(html`<div class="tabs">${TABS.map(([k, l]) => html`<a href="#/settings/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`)}</div><div id="b"></div><div id="sys"></div>`);
    const b = el.querySelector('#b');
    if (tab === 'agents') await agentsTab(b, s);
    else if (tab === 'backup') {
      const sys = await api.get('/api/system');
      b.innerHTML = String(html`<div class="grid g2"><div class="card"><form id="sf">${Object.entries(s.backup).map(([k, v]) => field(`backup.${k}`, v))}<div class="row end"><button class="btn primary">Save</button></div></form></div>
        <div class="card"><h3>${icon('db')} Backups <span class="right"><button class="btn sm primary" id="bk">Back up now</button></span></h3><div class="small dim">Folder: <span class="mono">${sys.data_dir}/backups</span>. Restore = stop the app and copy a backup over factory.db.</div>
        <table class="table" style="margin-top:8px"><tbody>${sys.backups.map((x) => html`<tr><td class="mono small">${x.name}</td><td class="small dim">${(x.size / 1024).toFixed(0)} KB</td><td class="small">${fmt.date(x.modified)}</td></tr>`)}</tbody></table></div></div>`);
      b.querySelector('#bk').onclick = (e) => act(e.currentTarget, () => api.post('/api/system/backup'), 'Backup created').then(() => this.render(el, params));
    } else {
      b.innerHTML = String(html`<div class="card"><form id="sf">${Object.entries(s[tab]).map(([k, v]) => field(`${tab}.${k}`, v))}<div class="row end"><button class="btn primary">Save ${TABS.find((t) => t[0] === tab)[1]}</button></div></form></div>`);
    }
    const f = b.querySelector('#sf');
    if (f) f.onsubmit = async (e) => { e.preventDefault(); await act(f.querySelector('.primary'), () => api.put(`/api/settings/${tab}`, collect(f, tab)), 'Settings saved'); };
    el.querySelector('#sys').innerHTML = String(await systemCard());
  },
};
