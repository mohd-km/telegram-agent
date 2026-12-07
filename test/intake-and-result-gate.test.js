import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, Gate, Jobs, tier0Answer } from '../src/core.js';
import { Bot } from '../src/bot.js';
import { parseIntakePrefix, executeIntakePrefix } from '../src/intake-prefix.js';
import { verifyReplyResult } from '../src/result-gate.js';

function makeEnv() {
  const dir = mkdtempSync(join(tmpdir(), 'tg-intake-'));
  const store = new Store(dir);
  const gate = new Gate(store);
  const sent = [];
  const send = async (chatId, text, markup, opts) => { sent.push({ chatId, text, opts }); return 101; };
  const answer = async () => {};
  return { dir, store, gate, sent, send, answer };
}

test('deterministic intake prefixes capture todo, shopping, reminder, memory, and correction with 0 LLM calls', async () => {
  const { dir, store, gate, sent, send, answer } = makeEnv();
  let llmCalls = 0;
  try {
    const jobs = new Jobs(store, async () => { llmCalls += 1; return 'should not run'; });
    const bot = new Bot({ allowed: ['42'], gate, jobs, store, send, answer });
    const chat = { id: 42, type: 'private' };
    const from = { id: 42 };

    await bot.handle({ message: { message_id: 1, chat, from, text: 'todo: renew passport' } });
    await bot.handle({ message: { message_id: 2, chat, from, text: 'shopping: coffee beans' } });
    await bot.handle({ message: { message_id: 3, chat, from, text: 'reminder: call dentist in 30 minutes' } });
    await bot.handle({ message: { message_id: 4, chat, from, text: 'remember: staging port is 8080' } });
    await bot.handle({ message: { message_id: 5, chat, from, text: '/teach always run tests before merge' } });

    assert.equal(llmCalls, 0);
    assert.equal(store.read('tasks', []).length, 1);
    assert.equal(store.read('shopping', []).length, 1);
    assert.equal(store.read('reminders', []).length, 1);
    assert.ok(store.read('reminders', [])[0].dueAt);
    assert.equal(store.read('memories', []).length, 1);
    assert.equal(store.read('corrections', []).length, 1);
    assert.equal(sent.length, 5);
    assert.match(sent[0].text, /Intake · 0 tokens · todo/);
    assert.match(sent[2].text, /Saved reminder: call dentist/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('expanded Tier-0 lookups answer reminders and calendar from local Store with 0 tokens', () => {
  const { dir, store } = makeEnv();
  try {
    store.write('reminders', [{ id: 'r1', text: 'Submit report', dueAt: '2026-12-08' }]);
    store.write('calendar', [{ time: '14:00', title: 'Design sync' }]);

    const rem = tier0Answer('show my reminders', { store });
    assert.equal(rem.tier, 0);
    assert.equal(rem.source, 'reminders');
    assert.match(rem.answer, /Submit report/);

    const cal = tier0Answer('what is on my calendar today', { store });
    assert.equal(cal.tier, 0);
    assert.equal(cal.source, 'calendar');
    assert.match(cal.answer, /Design sync/);

    assert.equal(parseIntakePrefix('plain question').matched, false);
    assert.equal(executeIntakePrefix('plain question', { store }), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('result gate flags [A] assumed completion claims and missing claimed files on job replies', async () => {
  const { dir, store, gate, sent, send, answer } = makeEnv();
  try {
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src', 'real.js'), 'export const ok = true;\n', 'utf8');

    assert.equal(verifyReplyResult('[W] Updated src/real.js', { workspaceRoot: dir }).ok, true);
    const bad = verifyReplyResult('[A] Deployed src/ghost.js live', { workspaceRoot: dir });
    assert.equal(bad.ok, false);
    assert.match(bad.warning, /Result Gate/);

    const jobs = new Jobs(store, async () => '[A] Fixed src/ghost.js and verified');
    const bot = new Bot({ allowed: ['42'], gate, jobs, store, send, answer, workspaceRoot: dir });
    await bot.handle({ message: { message_id: 10, chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/ask check build' } });
    await new Promise(r => setTimeout(r, 30));

    const completion = sent.find(m => m.text.includes('Job '));
    assert.ok(completion);
    assert.match(completion.text, /\[Result Gate\]/);
    assert.ok(store.read('audit', []).some(e => e.event === 'result_gate_flagged'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
