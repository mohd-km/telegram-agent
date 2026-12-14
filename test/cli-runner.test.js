import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { runCli } from '../src/cli-runner.js'
import { llmAdapter } from '../src/config.js'

test('CLI runner passes input without shell expansion and API fallback works', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'runner-test-'))
  try {
    const env = { ...process.env, PATH: dir, CLI_AGENT: 'claude', WORKSPACE_DIR: dir }
    if (process.platform !== 'win32') {
      writeFileSync(join(dir, 'claude'), '#!/bin/sh\nprintf "%s" "$2"\n', { mode: 0o700 })
      assert.equal(await runCli('literal $(echo dangerous)', { env }), 'literal $(echo dangerous)')
    }
    const fallback = llmAdapter({ ...env, CLI_AGENT: 'missing', LLM_PROVIDER: 'cli', LLM_API_KEY: 'test', LLM_BASE_URL: 'https://example.test/v1', LLM_MODEL: 'test' }, async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'fallback' } }] }) }))
    assert.equal(await fallback('hello', 'fast'), 'fallback')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
