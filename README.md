# Telegram Agent Control Desk

A single-owner Telegram bot for asking questions and managing tasks, with inline buttons to approve or decline actions.

The standalone edition grew out of the Telegram interface in the [Digital Brain project](https://brain.mohammed-km.in). It uses Node.js 22 built-ins and has no package dependencies.

[Try the demo](https://telegram.mohammed-km.in) · [Mohammed KM Projects](https://www.mohammed-km.in/projects)

## Try it

Run `npm run demo -- --once` for a short scripted session. Run `npm run demo` for an interactive terminal session. Type a command, `approve` or `decline` to tap the most recent demo button, or `exit` to leave. The demo uses temporary local state and no keys or network.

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

## How it connects to the Digital Brain and Discord

In my own system, Telegram is my mobile front door into my [Digital Brain Architecture](https://brain.mohammed-km.in), letting me send commands on the go and tap inline Approve or Decline buttons before any sensitive action runs. Alongside Telegram, [Discord Agent Desk](https://discord.mohammed-km.in) serves as my multi-channel workspace where dedicated department rooms (`#research`, `#build`, `#network`, `#operations`, `#health`) isolate context and bridge directly to each private web app. Both front doors share the same underlying task and approval layer: quick alerts and approvals stay fast in Telegram, while deep parallel streams stay organized in Discord. Run this repo standalone on your PC or a small VPS with your own BotFather token.

## Part of the Digital Brain Architecture

Start with the full system map: **[Digital Brain Architecture (brain.mohammed-km.in)](https://brain.mohammed-km.in)**

Think of the Digital Brain as the **DNA of your information**: a portable Markdown folder of memory, rules, and project state that can be cloned across multiple machines (a dual-computing setup with your local PC and an optional cloud server) and orchestrated by your coding agents (Claude Code, Codex, Gemini, Antigravity).

From a software standpoint, each repository below is intentionally shipped as an **independent, standalone tool** so you can install just one piece on your PC in two minutes with zero cloud required. Their value multiplies when you connect them around a shared Digital Brain folder and optional cloud node:

| Component | What it does in the system | Interactive Prototype | Open-Source Repo |
|---|---|---|---|
| **Digital Brain Architecture** | Core portable Markdown memory, routing, and dual-platform architecture | [brain.mohammed-km.in](https://brain.mohammed-km.in) | System architecture |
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
