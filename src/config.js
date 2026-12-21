import { randomUUID } from 'node:crypto';
import { runCli } from './cli-runner.js';
import { readFileSync, existsSync } from 'node:fs';
import { parseEnv } from 'node:util';
export function loadEnv(path = '.env', env = process.env) {
  if (!existsSync(path)) return env;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) if (env[key] === undefined) env[key] = value;
  return env;
}
export function llmAdapter(env, fetcher = fetch) {
  return async (prompt, mode, signal, { telegram, context, text = prompt } = {}) => {
    if (env.LLM_PROVIDER === 'input-engine') {
      if (!env.INPUT_ENGINE_URL) throw new Error('Set INPUT_ENGINE_URL to the Input Engine chat endpoint');
      const response = await fetcher(env.INPUT_ENGINE_URL, {
        method: 'POST',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
        headers: {
          'Content-Type': 'application/json',
          ...(env.INPUT_ENGINE_API_TOKEN ? { Authorization: `Bearer ${env.INPUT_ENGINE_API_TOKEN}` } : {}),
        },
        body: JSON.stringify({
          messageId: randomUUID(), scopeKey: telegram ? `telegram:chat:${telegram.chatId}` : 'telegram',
          mode: 'chat', effort: mode, text, context: { source: 'telegram' },
          history: context ? [{ role: 'user', text: context.question }, { role: 'assistant', text: context.answer }] : [],
        }),
      });
      if (!response.ok) throw new Error(`Input Engine returned ${response.status}`);
      const events = (await response.text()).split('\n').filter(line => line.trim()).map(line => JSON.parse(line));
      const error = events.find(event => event.type === 'error');
      if (error) throw new Error(error.message || 'Input Engine request failed');
      const done = events.find(event => event.type === 'done');
      if (!done) throw new Error('Incomplete Input Engine response');
      return done.text ?? events.filter(event => event.type === 'delta').map(event => event.text).join('');
    }
    if (env.LLM_PROVIDER === 'cli' || env.CLI_AGENT) {
      try { return await runCli(prompt, { env, signal }); }
      catch (error) { if (signal?.aborted || !env.LLM_API_KEY) throw error; }
    }
    if (!['openai-compatible', 'cli'].includes(env.LLM_PROVIDER) || !env.LLM_BASE_URL || !env.LLM_MODEL) throw new Error('Configure an openai-compatible provider, base URL and model');
    const url = new URL(env.LLM_BASE_URL); if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid provider URL');
    const response = await fetcher(url.toString().replace(/\/$/, '') + '/chat/completions', { method: 'POST', signal, headers: { 'content-type': 'application/json', ...(env.LLM_API_KEY ? { authorization: `Bearer ${env.LLM_API_KEY}` } : {}) }, body: JSON.stringify({ model: env.LLM_MODEL, messages: [{ role: 'system', content: mode === 'think' ? 'Think carefully and give a clear answer.' : 'Answer briefly and clearly.' }, { role: 'user', content: prompt }] }) });
    if (!response.ok) throw new Error(`Provider error ${response.status}`); const body = await response.json(); const result = body.choices?.[0]?.message?.content; if (typeof result !== 'string') throw new Error('Invalid provider response'); return result;
  };
}
