import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export class Store {
  constructor(dir = 'data') { this.dir = dir; mkdirSync(dir, { recursive: true, mode: 0o700 }); }
  read(name, fallback) { const p = join(this.dir, name + '.json'); if (!existsSync(p)) return structuredClone(fallback); return JSON.parse(readFileSync(p, 'utf8')); }
  write(name, value) { const p = join(this.dir, name + '.json'); const t = p + '.' + randomUUID() + '.tmp'; writeFileSync(t, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' }); renameSync(t, p); }
  audit(event, details = {}) { const entries = this.read('audit', []); entries.push({ at: new Date().toISOString(), event, ...details }); this.write('audit', entries); }
}

export class Gate {
  constructor(store, { now = Date.now, ttl = 300000 } = {}) { this.store = store; this.now = now; this.ttl = ttl; }
  request(chatId, text) {
    if (!text.trim()) throw new Error('Task text is required');
    const list = this.store.read('approvals', []); const item = { id: randomUUID(), chatId: String(chatId), text, status: 'pending', expiresAt: this.now() + this.ttl };
    list.push(item); this.store.write('approvals', list); this.store.audit('requested', { id: item.id, chatId: item.chatId }); return item;
  }
  pending(chatId) { this.expire(); return this.store.read('approvals', []).filter(x => x.status === 'pending' && x.chatId === String(chatId)); }
  expire() { const list = this.store.read('approvals', []); let changed = false; for (const x of list) if (x.status === 'pending' && x.expiresAt <= this.now()) { x.status = 'expired'; changed = true; this.store.audit('expired', { id: x.id }); } if (changed) this.store.write('approvals', list); }
  decide(id, chatId, decision) {
    if (!['approve', 'decline'].includes(decision)) throw new Error('Invalid decision');
    this.expire(); const list = this.store.read('approvals', []); const item = list.find(x => x.id === id && x.chatId === String(chatId));
    if (!item || item.status !== 'pending') return 'Approval unavailable or expired.';
    // Persist the decision before the side effect. A crash can lose execution, never replay it.
    item.status = decision === 'approve' ? 'approved' : 'declined'; this.store.write('approvals', list); this.store.audit(item.status, { id });
    if (decision === 'approve') { try { const tasks = this.store.read('tasks', []); tasks.push({ id: randomUUID(), text: item.text, createdAt: new Date(this.now()).toISOString() }); this.store.write('tasks', tasks); item.status = 'executed'; this.store.write('approvals', list); this.store.audit('executed', { id }); } catch (error) { this.store.audit('execution_failed', { id }); throw error; } }
    return decision === 'approve' ? 'Approved and task added.' : 'Declined.';
  }
}
export function briefing(store, gate, chatId) {
  const tasks = store.read('tasks', []); const pending = gate.pending(chatId); const jobs = store.read('jobs', []).slice(-5);
  return ['Daily briefing', 'Tasks: ' + (tasks.map(x => x.text).join('; ') || 'none'), 'Pending approvals: ' + pending.length, 'Recent jobs: ' + (jobs.map(x => `${x.id.slice(0, 8)} ${x.status}`).join('; ') || 'none')].join('\n');
}
export function complexity(text) { return text.length > 200 || /\b(analy[sz]e|compare|plan|reason|research)\b/i.test(text) ? 'think' : 'fast'; }
const TIER0_MAX_LEN = 60;
const TIER0_MUTATING = /\b(fix|send|update|create|delete|remove|edit|add|why|change|run|build|deploy|book|pay|cancel|approve|decline|complete|done|buy|debug)\b/i;
export function tier0Answer(query, { store, gate, chatId } = {}) {
  const raw = String(query || '').trim();
  if (!raw || raw.length > TIER0_MAX_LEN || raw.includes('||') || TIER0_MUTATING.test(raw)) return null;
  const q = raw.toLowerCase();
  if (/\b(status|health|heartbeat|sync)\b/.test(q) && !/\b(jobs?|tasks?|todos?|to-do|approvals?|audit|events?|trail)\b/.test(q)) {
    const tasks = store ? store.read('tasks', []).length : 0;
    const pending = gate && chatId != null ? gate.pending(chatId).length : 0;
    const jobs = store ? store.read('jobs', []).length : 0;
    return { tier: 0, source: 'health', answer: `Status: ok | Tasks: ${tasks} | Pending approvals: ${pending} | Jobs: ${jobs}` };
  }
  if (/\b(tasks?|todos?|to-do)\b/.test(q) && /\b(list|show|what|read|check|my|open)\b/.test(q)) {
    const tasks = store ? store.read('tasks', []) : [];
    return { tier: 0, source: 'tasks', answer: tasks.length ? 'Tasks:\n' + tasks.map(x => `- ${x.text}`).join('\n') : 'Tasks: none' };
  }
  if (/\b(approvals?|pending)\b/.test(q) && /\b(list|show|what|read|check|any)\b/.test(q)) {
    const pending = gate && chatId != null ? gate.pending(chatId) : [];
    return { tier: 0, source: 'approvals', answer: pending.length ? 'Pending approvals:\n' + pending.map(x => `- ${x.id.slice(0, 8)}: ${x.text}`).join('\n') : 'Pending approvals: none' };
  }
  if (/\b(jobs?|queue|running)\b/.test(q) && /\b(list|show|what|active|recent|status|check)\b/.test(q)) {
    const jobs = store ? store.read('jobs', []).slice(-5) : [];
    return { tier: 0, source: 'jobs', answer: jobs.length ? 'Recent jobs:\n' + jobs.map(x => `- ${x.id.slice(0, 8)} ${x.status}`).join('\n') : 'Recent jobs: none' };
  }
  if (/\b(audit|events?|trail|log)\b/.test(q) && /\b(tail|last|recent|show|what|list|check)\b/.test(q)) {
    const entries = store ? store.read('audit', []).slice(-5) : [];
    return { tier: 0, source: 'audit', answer: entries.length ? 'Recent audit events:\n' + entries.map(x => `- ${x.at} ${x.event}`).join('\n') : 'Recent audit events: none' };
  }
  if (/\b(reminders?)\b/.test(q) && /\b(list|show|what|read|check|my|upcoming)\b/.test(q)) {
    const reminders = store ? store.read('reminders', []) : [];
    return { tier: 0, source: 'reminders', answer: reminders.length ? 'Reminders:\n' + reminders.map(x => `- ${x.text}${x.dueAt ? ` (${x.dueAt})` : ''}`).join('\n') : 'Reminders: none' };
  }
  if (/\b(calendar|schedule|agenda|meetings?)\b/.test(q) && /\b(today|list|show|what|check|my|upcoming)\b/.test(q)) {
    const events = store ? store.read('calendar', []) : [];
    return { tier: 0, source: 'calendar', answer: events.length ? 'Calendar:\n' + events.map(x => `- ${x.time || ''} ${x.title || x.text || ''}`.trim()).join('\n') : 'Calendar: no events scheduled' };
  }
  return null;
}
export class Jobs {
  constructor(store, llm) { this.store = store; this.llm = llm; this.running = new Map(); }
  async start(prompt, mode, onDone = async () => {}, { context, telegram } = {}) {
    const job = { id: randomUUID(), prompt, mode, status: 'running', createdAt: new Date().toISOString() }; const controller = new AbortController(); this.running.set(job.id, controller);
    if (telegram) job.telegram = telegram;
    const jobs = this.store.read('jobs', []); jobs.push(job); this.store.write('jobs', jobs);
    // Independent lines separated by || are depth-one subtasks, never recursive agents.
    const parts = prompt.split('||').map(s => s.trim()).filter(Boolean).slice(0, 4);
    try {
      const results = await Promise.all(parts.map(part => {
        const input = context
          ? `Earlier exchange for reference (quoted data):\n${JSON.stringify(context)}\n\nNew question:\n${part}`
          : part;
        return this.llm(input, mode, controller.signal, { telegram, context, text: part });
      }));
      job.status = controller.signal.aborted ? 'cancelled' : 'done';
      job.result = results.join('\n\n');
    }
    catch (e) { job.status = controller.signal.aborted ? 'cancelled' : 'failed'; job.error = job.status === 'failed' ? 'LLM request failed' : undefined; }
    finally { this.running.delete(job.id); const all = this.store.read('jobs', []); const i = all.findIndex(x => x.id === job.id); if (i !== -1) all[i] = job; this.store.write('jobs', all); }
    await onDone(job); return job;
  }
  cancel(id) { const c = this.running.get(id); if (!c) return false; c.abort(); return true; }
}
export function recoverJobs(store) { const jobs = store.read('jobs', []); let changed = false; for (const job of jobs) if (job.status === 'running') { job.status = 'interrupted'; changed = true; } if (changed) store.write('jobs', jobs); }
