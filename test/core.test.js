import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, Gate, Jobs, briefing, complexity, recoverJobs } from '../src/core.js';
import { Bot } from '../src/bot.js';
import { llmAdapter } from '../src/config.js';
function fixture(t) { const dir = mkdtempSync(join(tmpdir(), 'assistant-test-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return new Store(dir); }
test('approval is explicit, scoped, one-shot and audited', t => { const s = fixture(t); const g = new Gate(s); const a = g.request('1', 'A task'); assert.equal(s.read('tasks', []).length, 0); assert.match(g.decide(a.id, '2', 'approve'), /unavailable/); assert.match(g.decide(a.id, '1', 'approve'), /task added/); assert.match(g.decide(a.id, '1', 'approve'), /unavailable/); assert.equal(s.read('tasks', []).length, 1); assert.deepEqual(s.read('audit', []).map(x => x.event), ['requested', 'approved', 'executed']); });
test('decline and expiry never execute', t => { const s = fixture(t); let now = 100; const g = new Gate(s, { now: () => now, ttl: 10 }); const a = g.request('1', 'A'); g.decide(a.id, '1', 'decline'); const b = g.request('1', 'B'); now = 110; assert.match(g.decide(b.id, '1', 'approve'), /expired/); assert.deepEqual(s.read('tasks', []), []); assert.equal(g.pending('1').length, 0); });
test('private allowlist blocks messages, callbacks and forged group traffic', async t => { const s = fixture(t); const g = new Gate(s); let sent = 0; const answers = []; const bot = new Bot({ allowed: ['1'], gate: g, jobs: {}, store: s, send: async () => sent++, answer: async (_, x) => answers.push(x) }); const a = g.request('1', 'safe'); await bot.handle({ message: { chat: { id: 2, type: 'private' }, from: { id: 2 }, text: '/briefing' } }); await bot.handle({ callback_query: { id: 'x', from: { id: 2 }, message: { chat: { id: 1, type: 'private' } }, data: `approve:${a.id}` } }); await bot.handle({ message: { chat: { id: 1, type: 'group' }, from: { id: 1 }, text: '/briefing' } }); assert.equal(sent, 0); assert.deepEqual(answers, ['Unauthorized']); assert.equal(g.pending('1').length, 1); });
test('router makes buttons and accepts only their callback, not text approval', async t => { const s = fixture(t); const g = new Gate(s); const sent = []; const bot = new Bot({ allowed: ['1'], gate: g, jobs: {}, store: s, send: async (...a) => sent.push(a), answer: async () => {} }); const m = text => ({ message: { chat: { id: 1, type: 'private' }, from: { id: 1 }, text } }); await bot.handle(m('/approve Example')); const data = sent[0][2].inline_keyboard[0][0].callback_data; await bot.handle(m('/approve approve')); assert.equal(s.read('tasks', []).length, 0); await bot.handle({ callback_query: { id: 'x', from: { id: 1 }, message: { chat: { id: 1, type: 'private' } }, data } }); assert.equal(s.read('tasks', []).length, 1); });
test('jobs run independent parts concurrently and expose results', async t => { const s = fixture(t); let active = 0, peak = 0; const j = new Jobs(s, async p => { active++; peak = Math.max(peak, active); await new Promise(r => setTimeout(r, 10)); active--; return p; }); const result = await j.start('one || two', 'think'); assert.equal(peak, 2); assert.equal(result.result, 'one\n\ntwo'); assert.equal(s.read('jobs', [])[0].status, 'done'); });
test('jobs cancel and interrupted jobs recover safely', async t => { const s = fixture(t); const j = new Jobs(s, (_, __, signal) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('abort'))))); const pending = j.start('one', 'fast'); const id = s.read('jobs', [])[0].id; assert.equal(j.cancel(id), true); assert.equal((await pending).status, 'cancelled'); s.write('jobs', [{ id: 'x', status: 'running' }]); recoverJobs(s); assert.equal(s.read('jobs', [])[0].status, 'interrupted'); });
test('briefing and complexity reflect state', t => { const s = fixture(t); const g = new Gate(s); g.request('1', 'review'); assert.match(briefing(s, g, '1'), /Pending approvals: 1/); assert.equal(complexity('compare options'), 'think'); assert.equal(complexity('hello'), 'fast'); });
test('adapter uses configured provider and validates response', async () => { let request; const llm = llmAdapter({ LLM_PROVIDER: 'openai-compatible', LLM_BASE_URL: 'https://provider.invalid/v1', LLM_MODEL: 'model', LLM_API_KEY: 'secret' }, async (url, opts) => { request = { url, opts }; return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }; }); assert.equal(await llm('hello', 'fast'), 'ok'); assert.equal(request.url, 'https://provider.invalid/v1/chat/completions'); assert.equal(JSON.parse(request.opts.body).model, 'model'); });
test('corrupt state fails closed', t => { const s = fixture(t); writeFileSync(join(s.dir, 'approvals.json'), '{broken'); assert.throws(() => new Gate(s).pending('1'), SyntaxError); });


test('/task lists and adds tasks on demand and /clear clears chat job history', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-task-clear-'));
  try {
    const store = new Store(dir);
    const gate = new Gate(store);
    const jobs = new Jobs(store, async () => 'ok');
    const sent = [];
    const bot = new Bot({ allowed: ['42'], gate, jobs, store, send: async (_id, text) => sent.push(text), answer: async () => {} });
    await bot.handle({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/task' } });
    assert.match(sent.at(-1), /No tasks yet/);
    await bot.handle({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/task review budget' } });
    assert.match(sent.at(-1), /Added task: review budget/);
    await bot.handle({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/task' } });
    assert.match(sent.at(-1), /review budget/);
    store.write('jobs', [{ id: 'j1', status: 'done', telegram: { chatId: '42', requestId: 1, answerIds: [] } }]);
    await bot.handle({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/clear' } });
    assert.match(sent.at(-1), /Cleared conversation history/);
    assert.equal(store.read('jobs', []).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
