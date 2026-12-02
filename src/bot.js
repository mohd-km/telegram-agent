import { briefing, complexity } from './core.js';
export class Bot {
  constructor({ allowed, gate, jobs, store, send, answer }) { Object.assign(this, { allowed: new Set(allowed.map(String)), gate, jobs, store, send, answer }); }
  authorized(chat, user) { return chat?.type === 'private' && String(chat.id) === String(user?.id) && this.allowed.has(String(chat.id)); }
  async handle(update) {
    const cb = update.callback_query; const msg = cb?.message || update.message; const chat = msg?.chat; const user = cb?.from || msg?.from;
    if (!this.authorized(chat, user)) { if (cb) await this.answer(cb.id, 'Unauthorized'); return; }
    const id = String(chat.id);
    if (cb) { const match = /^(approve|decline):([0-9a-f-]{36})$/.exec(cb.data || ''); const result = match ? this.gate.decide(match[2], id, match[1]) : 'Invalid button.'; await this.answer(cb.id, result); await this.send(id, result); return; }
    const [command, ...args] = (msg.text || '').trim().split(/\s+/); const text = args.join(' ');
    if (command === '/ask' || command === '/think') {
      if (!text) return this.send(id, 'Add a question after the command.');
      const mode = command === '/think' ? 'think' : complexity(text);
      void this.jobs.start(text, mode, async job => { await this.send(id, `Job ${job.id.slice(0, 8)} ${job.status}${job.result ? ':\n' + job.result : ''}`); }).catch(() => {});
      return this.send(id, `Started a ${mode} job. Use /jobs to see its ID.`);
    }
    if (command === '/approve') { if (text) { const item = this.gate.request(id, text); return this.send(id, `Add this task?\n${item.text}\nExpires in five minutes.`, { inline_keyboard: [[{ text: 'Approve', callback_data: `approve:${item.id}` }, { text: 'Decline', callback_data: `decline:${item.id}` }]] }); } const items = this.gate.pending(id); return this.send(id, items.length ? items.map(x => `${x.id.slice(0, 8)}: ${x.text}`).join('\n') : 'No pending approvals.'); }
    if (command === '/jobs') { const jobs = this.store.read('jobs', []).slice(-10); return this.send(id, jobs.length ? jobs.map(x => `${x.id} ${x.status}`).join('\n') : 'No jobs yet.'); }
    if (command === '/cancel') return this.send(id, this.jobs.cancel(text) ? 'Cancellation requested.' : 'No running job with that full ID.');
    if (command === '/briefing') return this.send(id, briefing(this.store, this.gate, id));
    return this.send(id, 'Commands: /ask, /think, /approve, /jobs, /briefing, /cancel');
  }
}
