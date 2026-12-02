import { createInterface } from 'node:readline/promises'
import { writeFileSync, existsSync } from 'node:fs'
import { detectAgents } from './cli-runner.js'
const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = async (label, fallback = '') => (await rl.question(`${label}${fallback ? ` [${fallback}]` : ''}: `)).trim() || fallback
const quote = value => JSON.stringify(value)
try {
  if (existsSync('.env') && (await ask('.env exists. Type overwrite to replace it')) !== 'overwrite') throw new Error('Existing .env left unchanged')
  const found = detectAgents(); console.log('Installed agents: ' + (found.join(', ') || 'none detected'))
  const token = await ask('Telegram bot token')
  const chat = await ask('Owner private chat ID')
  if (!token || !/^[1-9]\d*$/.test(chat)) throw new Error('A token and one numeric private chat ID are required')
  const workspace = await ask('Workspace directory', process.cwd())
  const selected = await ask('CLI agent (claude, codex, gemini, agy, or none for API)', found[0] || 'none')
  if (!['claude', 'codex', 'gemini', 'agy', 'none'].includes(selected)) throw new Error('Choose a listed CLI agent or none')
  const agent = selected === 'none' ? '' : selected
  const base = await ask('API base URL (required for API fallback)')
  const model = await ask('API model (required for API fallback)')
  const key = await ask('Optional API key')
  const values = { TELEGRAM_BOT_TOKEN: token, ALLOWED_CHAT_IDS: chat, WORKSPACE_DIR: workspace, LLM_PROVIDER: agent ? 'cli' : 'openai-compatible', CLI_AGENT: agent, LLM_BASE_URL: base, LLM_MODEL: model, LLM_API_KEY: key }
  writeFileSync('.env', Object.entries(values).map(([k,v]) => `${k}=${quote(v)}`).join('\n') + '\n', { mode: 0o600 })
  console.log('Saved .env. Keep it private.')
} catch (e) { console.error(e.message); process.exitCode = 1 } finally { rl.close() }
