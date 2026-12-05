import { Store, Gate, Jobs, briefing, recoverJobs } from './core.js';
import { Bot } from './bot.js';
import { loadEnv, llmAdapter } from './config.js';
const env = loadEnv(); const token = env.TELEGRAM_BOT_TOKEN; const allowed = (env.ALLOWED_CHAT_IDS || '').split(',').map(x => x.trim()).filter(Boolean);
if (!token || allowed.length !== 1 || !/^[1-9]\d*$/.test(allowed[0])) throw new Error('Set a bot token and exactly one private owner chat ID');
const hour = Number(env.BRIEFING_HOUR ?? 9); if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error('BRIEFING_HOUR must be 0 to 23');
const store = new Store(); recoverJobs(store); const gate = new Gate(store); const jobs = new Jobs(store, llmAdapter(env));
let stopping = false; const stop = new AbortController(); process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown); function shutdown() { stopping = true; stop.abort(); for (const c of jobs.running.values()) c.abort(); }
async function api(method, body, signal) { const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal }); const data = await r.json(); if (!r.ok || !data.ok) throw new Error(`Telegram request failed (${r.status})`); return data.result; }
const send = async (id, text, markup, { replyTo, onMessage } = {}) => {
  for (let i = 0; i < text.length; i += 4000) {
    const sent = await api('sendMessage', {
      chat_id: id,
      text: text.slice(i, i + 4000),
      ...(markup && i === 0 ? { reply_markup: markup } : {}),
      ...(replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {})
    });
    onMessage?.(sent.message_id);
  }
};
const bot = new Bot({ allowed, gate, jobs, store, send, answer: (id, text) => api('answerCallbackQuery', { callback_query_id: id, text }) });
let offset = store.read('offset', 0); let lastDay = store.read('briefing', {}).day;
while (!stopping) {
  try {
    const now = new Date(); const day = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    if (now.getHours() >= hour && day !== lastDay) { await send(allowed[0], briefing(store, gate, allowed[0])); lastDay = day; store.write('briefing', { day }); }
    const updates = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'edited_message', 'callback_query'] }, stop.signal);
    for (const update of updates) { try { await bot.handle(update); } catch { console.error('Update failed'); } offset = update.update_id + 1; store.write('offset', offset); }
  } catch { if (!stopping) { console.error('Polling failed; retrying'); await new Promise(resolve => setTimeout(resolve, 3000)); } }
}
