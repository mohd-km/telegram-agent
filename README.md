# Telegram Agent Control Desk

A standalone single-owner Telegram control desk for asking questions and managing tasks, with inline buttons to approve or decline actions. Run it completely alone, or pair it with Input Engine, Agent Engine, and Memory Hub if you prefer Telegram over Discord.

The bot began as the mobile command and approval interface for the Digital Brain project. This edition uses Node.js 22 built-ins and has no package dependencies.

[Try the demo](https://telegram.mohammed-km.in) · [Mohammed KM Projects](https://www.mohammed-km.in/projects)

## Quickstart

```bash
git clone https://github.com/mohd-km/telegram-agent.git && cd telegram-agent
npm run demo -- --once
```

## Try it

Run `npm run demo -- --once` for a short scripted session. Run `npm run demo` for an interactive terminal session. Type a command, `approve` or `decline` to tap the most recent demo button, or `exit` to leave. The demo uses temporary local state and no keys or network.

## Configuration

Run `npm run setup` or copy `.env.example` to `.env`. Demo mode (`npm run demo -- --once`) runs locally with zero keys or network access.

| Variable | Default | Purpose |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | required | Bot token from BotFather for your private control desk bot. |
| `ALLOWED_CHAT_IDS` | required | Comma-separated allowlist of owner chat IDs. Private chat ID must also match sender ID. |
| `LLM_PROVIDER` | `openai-compatible` | Provider mode: `openai-compatible`, `cli`, or `input-engine`. |
| `CLI_AGENT` | blank | Local coding CLI runner (`claude`, `codex`, `gemini`, or `agy`) when `LLM_PROVIDER=cli`. |
| `WORKSPACE_DIR` | current directory | Working directory for CLI runs. |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | blank | Credentials, API root, and model name for `openai-compatible` providers. |
| `BRIEFING_HOUR` | `9` | Local hour (`0` to `23`) for the daily briefing message. |
| `TZ` | `UTC` | Process timezone used for briefing scheduling. |
| `INPUT_ENGINE_URL` | blank | Optional Input Engine `/api/chat` endpoint when `LLM_PROVIDER=input-engine`. |
| `INPUT_ENGINE_API_TOKEN` | blank | Optional shared bearer token for Input Engine. |

## Run the bot

Run `npm run setup` and enter your bot token and one private owner ID in `ALLOWED_CHAT_IDS`. The wizard detects installed Claude, Codex, Gemini and Antigravity (`agy`) CLIs and lets you choose one, a workspace and an optional API fallback. Sign in to your CLI separately. An existing `.env` is replaced only if you type `overwrite`. A private chat ID must also match the sender ID. Groups and other users are ignored. Start the bot with `npm start`. Run one instance against a given data directory and bot token.

For API answers or fallback, set `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL` to your provider's API root, and `LLM_MODEL`. Set `LLM_API_KEY` if the provider requires it. The adapter sends chat-completions requests to that endpoint. Choose a provider and URL you trust; prompts leave your machine when you use it. Use HTTPS for remote providers.

`BRIEFING_HOUR` is a local hour from 0 to 23, default 9. `TZ` controls the process timezone. A running bot sends one briefing per local calendar day after that hour. If it is offline at the scheduled hour, it sends on the next start. It does not backfill missed days.

## Commands

- `/ask question` checks the strict read-only Tier-0 fast-answer bypass first for short unambiguous lookups (under 60 characters, no action verbs, no reply context), answering local status, tasks, reminders, calendar, pending approvals, recent jobs or audit log in under 300 ms with 0 LLM tokens. Everything else routes to a fast or think prompt using a small local heuristic.
- Short plain-text lookups (for example `show my tasks`, `show my reminders`, `what is on my calendar today`, or `check status`) also hit the Tier-0 read-only fast-answer bypass without waking an LLM.
- Deterministic intake prefixes (`todo:`, `shopping:`, `reminder:`, `remember:`, `correction:` or `/teach`) capture items directly into local JSON state with 0 LLM tokens and an audit log entry.
- Completed job replies pass through the lightweight Result Gate (`src/result-gate.js`), which flags unverified `[A]` provenance claims on completion lines or missing claimed local files before delivery.
- `/think question` always uses the think prompt and skips the Tier-0 bypass.
- The bot sends job updates as replies to your command. Use Telegram’s Reply action on an earlier question or answer, then type `/ask` or `/think` with your follow-up. The bot includes a short excerpt of that exchange. A command sent on its own starts fresh.
- If you edit a message that already started a job, the bot replies with its status. Check `/jobs` before sending a correction as a new command.
- `/ask first || second` runs up to four independent parts concurrently. This is one level of parallel work. Results are joined in order.
- `/approve task text` requests permission to add a local task. Tap Approve or Decline within five minutes. `/approve` lists pending requests. Text commands cannot grant approval.
- `/jobs` shows recent jobs and full IDs. `/cancel full-id` requests cancellation of a running job.
- `/briefing` shows local tasks, pending approvals and recent job outcomes.

The approval gate adds a local task. A coding CLI can also edit files and run commands according to its own permissions, so review its sandbox and approval settings before enabling it. A failed CLI can have made changes before API fallback runs the prompt again. Add your own action handlers only after reviewing their security and recovery behavior. Approvals are tied to the owner, expire, and can be used once. Decisions are recorded before execution; a crash between those steps can leave an approved action unexecuted. It will not be replayed automatically.

State and the JSON audit log live in `data/`, which is ignored by Git. Files are created with owner-only permissions where supported. Protect the host and back up the directory if you need the history. Job prompts and results are stored locally. The bot saves polling offsets after handling updates; delivery or briefing messages can be duplicated if the process stops at the wrong moment. Do not run multiple instances against the same state. Telegram and provider availability are outside this repository's control.

Run `node --test` to check the local suite. The tests use fake network responses and do not need credentials.

## Optional VPS

You can run the same setup on your own VPS with a local CLI or an API provider. Keep the token and state private, and run only one bot instance per token. A cloud server is optional.

## Interactive prototype & visual flow

Try the live browser prototype (zero setup, runs in your browser): [telegram.mohammed-km.in](https://telegram.mohammed-km.in)

## Preview

![Desktop preview](docs/screenshot-desktop.png)

```mermaid
flowchart LR
  A[Your Telegram Chat] --> B[Allowlist Check]
  B --> T0{Tier-0 Read-Only Lookup?}
  T0 -->|Short local lookup, 0 tokens| F[Reply & Audit Log]
  T0 -->|Needs reasoning or action| C[Command & Complexity Router]
  C -->|Sensitive Action| D[Inline Approve / Decline Buttons]
  C -->|Normal Request| E[Local CLI Agent or LLM]
  D -->|Approved| E
  E --> F
```

## Standalone and interconnectivity

`telegram-agent` is designed as a standalone single-owner Telegram control desk. Developers who prefer Telegram over Discord can run it alone or connect it to [Input Engine](https://github.com/mohd-km/input-engine), [Agent Engine](https://github.com/mohd-km/agent-engine), and [Memory Hub](https://github.com/mohd-km/memory-hub):

- For multi-channel work and project rooms, use [Discord Agent](https://github.com/mohd-km/discord-agent) instead. Configure opt-in project keys under `projects` and start a project thread with `/project <slug> <request>` in its function channel.
- To share a task with [Memory Hub](https://github.com/mohd-km/memory-hub), use the hub CLI on the same host. Run `hub-track context-turn telegram user "Plan the workshop" - "Workshop"`, save the returned ID, then run `hub-track context-handoff telegram "<context-id>" "Draft the agenda"` to get a continuation brief. An embedding app can call these commands in its own trusted adapter and post only owner-authorized turns.
- To dispatch through [Agent Engine](https://github.com/mohd-km/agent-engine), an embedding app can supply the runner to `new Jobs(store, runner)` from `src/core.js`. Implement `runner(prompt, mode, signal)` by posting `{ prompt, mode }` to the engine worker's `POST /run` with `Authorization: Bearer <WORKER_TOKEN>`, passing the abort signal and returning `result`. The built-in Telegram polling entry point still uses the local CLI or configured API from `.env`.

### Optional Input Engine backend

Set `LLM_PROVIDER=input-engine` and point `INPUT_ENGINE_URL` at [Input Engine](https://github.com/mohd-km/input-engine)'s `/api/chat` endpoint. Set the same `INPUT_ENGINE_API_TOKEN` on each side when the endpoint requires it. Telegram jobs send a chat scope and include the earlier exchange only for explicit replies. Tasks and inline approvals stay in Telegram Agent.

## Part of the Digital Brain Architecture

Start with the full system map: **[Digital Brain Architecture (brain.mohammed-km.in)](https://brain.mohammed-km.in)**

Think of the Digital Brain as the **DNA of your information**: a portable local knowledge folder of memory, rules, and project state that can be cloned across multiple machines (a dual-computing setup with your local PC and an optional cloud server) and orchestrated by your coding agents (Claude Code, Codex, Gemini, Antigravity).

From a software standpoint, each repository below is intentionally shipped as an **independent, standalone tool** so you can install just one piece on your PC in two minutes with zero cloud required. Their value multiplies when you connect them around a shared Digital Brain folder and optional cloud node:

| Component | What it does in the system | Interactive Prototype | Open-Source Repo |
|---|---|---|---|
| **Digital Brain Architecture** | Core portable knowledge memory, routing, and dual-platform architecture | [brain.mohammed-km.in](https://brain.mohammed-km.in) | System architecture |
| **Multi-Node Agent Engine** | Routes work across local CLIs, API failover, and PC + cloud compute nodes | [engine.mohammed-km.in](https://engine.mohammed-km.in) | [mohd-km/agent-engine](https://github.com/mohd-km/agent-engine) |
| **Personal Agent Memory Hub** | Daily one-page hub for tasks, 5-type inline approvals, and multi-agent job tracking | [hub.mohammed-km.in](https://hub.mohammed-km.in) | [mohd-km/memory-hub](https://github.com/mohd-km/memory-hub) |
| **Deep Research Report Desk** | Report-first research workspace with inline SVG charts to ingest new ideas into your brain | [desk.mohammed-km.in](https://desk.mohammed-km.in) | [mohd-km/research-desk](https://github.com/mohd-km/research-desk) |
| **Software Build Pipeline** | Staged Idea -> Spec -> Approve -> Build -> Verify cockpit for software projects | [builder.mohammed-km.in](https://builder.mohammed-km.in) | [mohd-km/build-pipeline](https://github.com/mohd-km/build-pipeline) |
| **Personal Network and People Graph** | Human-first personal CRM for circles, warm intro paths, meeting prep, and opportunities | [people.mohammed-km.in](https://people.mohammed-km.in) | [mohd-km/people-network](https://github.com/mohd-km/people-network) |
| **Telegram Agent Control Desk** **(this repo)** | Mobile chat front door with allowlist auth, inline Approve/Decline buttons, and briefings | [telegram.mohammed-km.in](https://telegram.mohammed-km.in) | [mohd-km/telegram-agent](https://github.com/mohd-km/telegram-agent) |
| **Discord Agent Desk** | Multi-channel department server with isolated thread context, webhook personas, and private app bridges | [discord.mohammed-km.in](https://discord.mohammed-km.in) | [mohd-km/discord-agent](https://github.com/mohd-km/discord-agent) |
| **Personal Finance Tracker (v1)** | Automated regex-first email ingestion, deterministic categorization, 6-month stats, and pluggable Input Engine | [finance.mohammed-km.in](https://finance.mohammed-km.in) | [mohd-km/finance-tracker](https://github.com/mohd-km/finance-tracker) |
| **Call Agent (Voice Agent Bridge)** | Three-lane PSTN phone assistant with owner, guest, and outbound lanes plus unified call + WhatsApp contact memory | [call.mohammed-km.in](https://call.mohammed-km.in) | [mohd-km/voice-agent-bridge](https://github.com/mohd-km/voice-agent-bridge) |
| **Live Voice Assistant** | Direct browser-to-ElevenLabs WebRTC orb with standing token pool prefetch, hardware AEC barge-in, and warm workers | [talk.mohammed-km.in](https://talk.mohammed-km.in) | [mohd-km/live-voice-assistant](https://github.com/mohd-km/live-voice-assistant) |
