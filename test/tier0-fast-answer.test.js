import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, Gate, Jobs, tier0Answer } from '../src/core.js';
import { Bot } from '../src/bot.js';

function makeStore(t) {
  const dir = mkdtempSync(join(tmpdir(), 'telegram-tier0-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return new Store(dir);
}

test('tier0Answer serves short read-only lookups in under 300 ms with zero LLM calls', async t => {
  const store = makeStore(t);
  const gate = new Gate(store);
  const approval = gate.request('1', 'Send weekly summary');
  gate.decide(approval.id, '1', 'approve');
  gate.request('1', 'Review draft notes');
  store.write('jobs', [{ id: '12345678-aaaa-bbbb-cccc-1234567890ab', status: 'done', prompt: 'Hello', result: 'Hi' }]);

  const llmCalls = [];
  const sent = [];
  const bot = new Bot({
    allowed: ['1'],
    gate,
    store,
    jobs: new Jobs(store, async prompt => {
      llmCalls.push(prompt);
      return 'LLM reply';
    }),
    send: async (chatId, text, markup, opts) => {
      sent.push({ chatId, text, replyTo: opts?.replyTo });
    },
    answer: async () => {}
  });

  const queries = [
    { text: 'show recent audit log', source: 'audit', expect: /executed/ },
    { text: 'check status', source: 'health', expect: /Status: ok \| Tasks: 1 \| Pending approvals: 1 \| Jobs: 1/ },
    { text: '/ask show my tasks', source: 'tasks', expect: /Send weekly summary/ },
    { text: 'list pending approvals', source: 'approvals', expect: /Review draft notes/ },
    { text: '/ask show recent jobs', source: 'jobs', expect: /12345678 done/ }
  ];

  const startedAt = performance.now();
  for (let i = 0; i < queries.length; i++) {
    await bot.handle({
      message: {
        message_id: 20 + i,
        chat: { id: 1, type: 'private' },
        from: { id: 1 },
        text: queries[i].text
      }
    });
    const last = sent.at(-1);
    assert.match(last.text, new RegExp(`\\[Tier-0 · 0 tokens · ${queries[i].source}\\]`));
    assert.match(last.text, queries[i].expect);
    assert.equal(last.replyTo, 20 + i);
  }
  const elapsedMs = performance.now() - startedAt;
  assert.ok(elapsedMs < 300, `Expected Tier-0 lookups under 300 ms, got ${elapsedMs.toFixed(1)} ms`);
  assert.equal(llmCalls.length, 0);
  assert.equal(store.read('jobs', []).length, 1);
  assert.equal(store.read('audit', []).filter(e => e.event === 'tier0_fast_answer').length, queries.length);
});

test('tier0Answer rejects action verbs, long text, /think, multi-part prompts and quoted replies', async t => {
  const store = makeStore(t);
  const gate = new Gate(store);

  // Action / mutating verbs must never hit Tier-0
  assert.equal(tier0Answer('add milk to my tasks', { store, gate, chatId: '1' }), null);
  assert.equal(tier0Answer('delete my tasks list', { store, gate, chatId: '1' }), null);
  assert.equal(tier0Answer('why is sync status slow', { store, gate, chatId: '1' }), null);
  assert.equal(tier0Answer('fix status now', { store, gate, chatId: '1' }), null);
  assert.equal(tier0Answer('show my tasks || check status', { store, gate, chatId: '1' }), null);
  assert.equal(tier0Answer('show my tasks ' + 'x'.repeat(60), { store, gate, chatId: '1' }), null);

  const llmCalls = [];
  const sent = [];
  const bot = new Bot({
    allowed: ['1'],
    gate,
    store,
    jobs: new Jobs(store, async prompt => {
      llmCalls.push(prompt);
      return 'LLM reply';
    }),
    send: async (chatId, text, markup, opts) => {
      sent.push({ chatId, text, replyTo: opts?.replyTo });
    },
    answer: async () => {}
  });

  // /think always wakes the LLM even on a short lookup phrase
  await bot.handle({
    message: { message_id: 50, chat: { id: 1, type: 'private' }, from: { id: 1 }, text: '/think show my tasks' }
  });
  await new Promise(resolve => setImmediate(resolve));

  // Quoted reply skips Tier-0 so follow-up context goes to the LLM
  await bot.handle({
    message: {
      message_id: 51,
      chat: { id: 1, type: 'private' },
      from: { id: 1 },
      text: '/ask show my tasks',
      reply_to_message: { message_id: 50 }
    }
  });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(llmCalls.length, 2);
});
