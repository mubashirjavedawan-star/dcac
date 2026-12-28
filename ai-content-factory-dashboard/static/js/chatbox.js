// Reusable chat panel (main assistant and every agent). History lives in the database.
import { api } from './api.js';
import { html, icon, esc, fmt, toast } from './ui.js';

const isUrdu = (t) => /[\u0600-\u06FF]/.test(t);

function bubble(m) {
  const ur = isUrdu(m.content);
  return html`<div class="msg ${m.role}" ${ur ? html`dir="auto"` : ''}><div ${ur ? html`class="urdu" dir="auto"` : ''}>${m.content}</div>
    <div class="meta">${m.role === 'assistant' ? (m.provider === 'offline' ? 'offline · from database' : (m.provider || '')) : 'you'} · ${fmt.date(m.created_at)}</div></div>`;
}

export async function mountChat(container, { agent = null, suggestions = [] } = {}) {
  container.innerHTML = String(html`<div class="chat">
    ${suggestions.length ? html`<div class="chips">${suggestions.map((s) => html`<span class="chip">${s}</span>`)}</div>` : ''}
    <div class="msgs"></div>
    <div class="composer"><textarea placeholder="Message${agent ? ' this agent' : ' the assistant'} — Urdu or English. Enter to send, Shift+Enter for a new line"></textarea>
      <div style="display:flex;flex-direction:column;gap:6px"><button class="btn primary send">${icon('send')} Send</button><button class="btn ghost sm clear">Clear</button></div></div></div>`);
  const msgs = container.querySelector('.msgs');
  const ta = container.querySelector('textarea');
  const sendBtn = container.querySelector('.send');
  const q = agent ? `?agent=${encodeURIComponent(agent)}` : '';
  const load = async () => {
    const r = await api.get(`/api/chat${q}`);
    msgs.innerHTML = r.messages.length ? r.messages.map((m) => String(bubble(m))).join('')
      : String(html`<div class="empty">${icon('chat')}<div>No messages yet.</div></div>`);
    msgs.scrollTop = msgs.scrollHeight;
  };
  const send = async () => {
    const text = ta.value.trim(); if (!text) return;
    ta.value = ''; sendBtn.disabled = true;
    msgs.insertAdjacentHTML('beforeend', String(bubble({ role: 'user', content: text, created_at: new Date().toISOString() })));
    msgs.insertAdjacentHTML('beforeend', '<div class="msg assistant typing"><span class="muted">Thinking… (Claude can take up to a minute)</span></div>');
    msgs.scrollTop = msgs.scrollHeight;
    try { await api.post('/api/chat', { message: text, agent }); } catch (e) { toast(e.message, 'err'); }
    sendBtn.disabled = false; await load();
  };
  sendBtn.onclick = send;
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  container.querySelector('.clear').onclick = async () => { if (confirm('Clear this conversation history?')) { await api.del(`/api/chat${q}`); load(); } };
  container.querySelectorAll('.chip').forEach((c) => (c.onclick = () => { ta.value = c.textContent; ta.focus(); }));
  await load();
}
