import { api } from '../api.js';
import { html, icon, badge } from '../ui.js';
import { mountChat } from '../chatbox.js';

export default {
  title: 'AI Assistant', sub: 'Ask about research, production, costs and performance — answers use your real data',
  async render(el) {
    const s = await api.get('/api/system');
    el.innerHTML = String(html`
      ${s.llm.available ? '' : html`<div class="notice warn">${icon('alert')}<div><b>Claude unavailable:</b> ${s.llm.detail}<br>Status, research, rejection and expense questions are still answered directly from the database.</div></div>`}
      <div class="card"><h3>${icon('chat')} Main assistant <span class="right">${s.llm.available ? badge('connected', s.llm.provider) : badge('error', 'offline mode')}</span></h3><div id="cb"></div></div>`);
    await mountChat(el.querySelector('#cb'), { suggestions: [
      "What is today's research progress?", 'Which topics are trending?', 'Why did the Fact Checker reject this topic?',
      'Explain the current production status.', 'Show me the monthly expenses.', 'Suggest a better hook for the latest script.',
      'Improve the latest script.'] });
  },
};
