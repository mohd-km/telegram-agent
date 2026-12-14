import { briefing, complexity, tier0Answer } from './core.js';
import { executeIntakePrefix } from './intake-prefix.js';
import { verifyReplyResult } from './result-gate.js';
export class Bot {
  constructor({ allowed, gate, jobs, store, send, answer, workspaceRoot }) { Object.assign(this, { allowed: new Set(allowed.map(String)), gate, jobs, store, send, answer, workspaceRoot }); }
  authorized(chat, user) { return chat?.type === 'private' && String(chat.id) === String(user?.id) && this.allowed.has(String(chat.id)); }
  async handle(update) {
    const cb = update.callback_query; const edited = update.edited_message;
    const msg = cb?.message || update.message || edited; const chat = msg?.chat; const user = cb?.from || msg?.from;
    if (!this.authorized(chat, user)) { if (cb) await this.answer(cb.id, 'Unauthorized'); return; }
    const id = String(chat.id);
    if (cb) { const match = /^(approve|decline):([0-9a-f-]{36})$/.exec(cb.data || ''); const result = match ? this.gate.decide(match[2], id, match[1]) : 'Invalid button.'; await this.answer(cb.id, result); await this.send(id, result); return; }
    if (edited) {
      const requestId = edited.message_id;
      const original = this.store.read('jobs', []).findLast(job =>
        job.telegram?.chatId === id && job.telegram.requestId === requestId);
      if (!original) return;
      const state = this.jobs.running.has(original.id) ? 'is still running' : 'has already started';
      return this.send(id, `The original job ${state}. Check /jobs before sending a correction as a new command.`,
        undefined, { replyTo: requestId });
    }
    const rawText = (msg.text || '').trim();
    const [command, ...args] = rawText.split(/\s+/); const text = args.join(' ');
    if (command === '/ask' || command === '/think') {
      if (!text) return this.send(id, 'Add a question after the command.');
      const requestId = msg.message_id;
      const replyId = msg.reply_to_message?.message_id;
      if (command === '/ask' && !replyId) {
        const hit = tier0Answer(text, { store: this.store, gate: this.gate, chatId: id });
        if (hit) {
          this.store?.audit('tier0_fast_answer', { source: hit.source, chatId: id });
          return this.send(id, `[Tier-0 · 0 tokens · ${hit.source}]\n${hit.answer}`, undefined, { replyTo: requestId });
        }
      }
      const mode = command === '/think' ? 'think' : complexity(text);
      const previous = replyId && this.store.read('jobs', []).findLast(job =>
        job.telegram?.chatId === id && job.status === 'done' &&
        (job.telegram.requestId === replyId || job.telegram.answerIds.includes(replyId)));
      const context = previous && {
        question: previous.prompt.slice(0, 2000),
        answer: (previous.result || '').slice(0, 4000)
      };
      const started = this.send(id, `Started a ${mode} job. Use /jobs to see its ID.`, undefined, { replyTo: requestId });
      void this.jobs.start(text, mode, async job => {
        await started.catch(() => {});
        const gateCheck = job.result ? verifyReplyResult(job.result, { workspaceRoot: this.workspaceRoot }) : { ok: true, warning: '' };
        if (!gateCheck.ok) {
          this.store?.audit('result_gate_flagged', { jobId: job.id, issues: gateCheck.issues });
        }
        const body = job.result
          ? `:\n${job.result}${gateCheck.warning ? `\n\n${gateCheck.warning}` : ''}`
          : '';
        await this.send(id, `Job ${job.id.slice(0, 8)} ${job.status}${body}`, undefined, {
          replyTo: requestId,
          onMessage: messageId => {
            if (!job.telegram || !Number.isSafeInteger(messageId)) return;
            const jobs = this.store.read('jobs', []);
            const saved = jobs.find(entry => entry.id === job.id);
            if (!saved) return;
            saved.telegram.answerIds.push(messageId);
            this.store.write('jobs', jobs);
          }
        });
      }, { context, telegram: requestId && { chatId: id, requestId, answerIds: [] } }).catch(() => {});
      return started;
    }
    if (command === '/approve') { if (text) { const item = this.gate.request(id, text); return this.send(id, `Add this task?\n${item.text}\nExpires in five minutes.`, { inline_keyboard: [[{ text: 'Approve', callback_data: `approve:${item.id}` }, { text: 'Decline', callback_data: `decline:${item.id}` }]] }); } const items = this.gate.pending(id); return this.send(id, items.length ? items.map(x => `${x.id.slice(0, 8)}: ${x.text}`).join('\n') : 'No pending approvals.'); }
    if (command === '/jobs') { const jobs = this.store.read('jobs', []).slice(-10); return this.send(id, jobs.length ? jobs.map(x => `${x.id} ${x.status}`).join('\n') : 'No jobs yet.'); }
    if (command === '/cancel') return this.send(id, this.jobs.cancel(text) ? 'Cancellation requested.' : 'No running job with that full ID.');
    if (command === '/task') {
      const tasks = this.store.read('tasks', []);
      if (!text) return this.send(id, tasks.length ? 'Tasks:\n' + tasks.map(x => `- ${x.text}`).join('\n') : 'No tasks yet.');
      tasks.push({ id: `${Date.now()}`, text, createdAt: new Date().toISOString() });
      this.store.write('tasks', tasks);
      this.store.audit('task_added', { chatId: id, text });
      return this.send(id, `Added task: ${text}`);
    }
    if (command === '/clear') {
      const jobs = this.store.read('jobs', []).filter(j => j.telegram?.chatId !== id);
      this.store.write('jobs', jobs);
      this.store.audit('history_cleared', { chatId: id });
      return this.send(id, 'Cleared conversation history.');
    }
    if (command === '/briefing') return this.send(id, briefing(this.store, this.gate, id));
    if (rawText && !msg.reply_to_message) {
      const intake = executeIntakePrefix(rawText, { store: this.store, chatId: id });
      if (intake) {
        return this.send(id, intake.reply, undefined, { replyTo: msg.message_id });
      }
      if (!rawText.startsWith('/')) {
        const hit = tier0Answer(rawText, { store: this.store, gate: this.gate, chatId: id });
        if (hit) {
          this.store?.audit('tier0_fast_answer', { source: hit.source, chatId: id });
          return this.send(id, `[Tier-0 · 0 tokens · ${hit.source}]\n${hit.answer}`, undefined, { replyTo: msg.message_id });
        }
      }
    }
    return this.send(id, 'Commands: /ask, /think, /task, /approve, /jobs, /clear, /briefing, /cancel (or prefixes: todo:, shopping:, reminder:, remember:, correction:)');
  }
}
