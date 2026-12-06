import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Store, Gate, Jobs } from './core.js';
import { Bot } from './bot.js';
const dir = mkdtempSync(join(tmpdir(), 'assistant-demo-')); const store = new Store(dir); const gate = new Gate(store); const jobs = new Jobs(store, async text => `Demo answer: ${text}`); let buttons;
const bot = new Bot({ allowed: ['1'], gate, jobs, store, send: async (_, text, markup) => { console.log(`Bot: ${text}`); if (markup) { buttons = markup.inline_keyboard[0]; console.log('Buttons: approve / decline'); } }, answer: async (_, text) => console.log(`Button: ${text}`) });
const message = text => bot.handle({ message: { chat: { id: 1, type: 'private' }, from: { id: 1 }, text } });
const tap = value => bot.handle({ callback_query: { id: 'demo', from: { id: 1 }, message: { chat: { id: 1, type: 'private' } }, data: buttons?.find(b => b.text.toLowerCase() === value)?.callback_data } });
try {
  await message('/ask hello'); await new Promise(resolve => setImmediate(resolve)); await message('/approve Review the weekly plan'); await tap('approve'); await message('show my tasks'); await message('/briefing');
  if (!process.argv.includes('--once')) { const rl = createInterface({ input: process.stdin, output: process.stdout }); try { while (true) { const line = await rl.question('> '); if (line === 'exit') break; if (line === 'approve' || line === 'decline') await tap(line); else await message(line); } } finally { rl.close(); } }
} finally { rmSync(dir, { recursive: true, force: true }); }
