import { runCli } from './cli-runner.js';
import { readFileSync, existsSync } from 'node:fs';
import { parseEnv } from 'node:util';
export function loadEnv(path = '.env', env = process.env) {
  if (!existsSync(path)) return env;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) if (env[key] === undefined) env[key] = value;
  return env;
}
export function llmAdapter(env, fetcher = fetch) {
  return async (prompt, mode, signal) => {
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
