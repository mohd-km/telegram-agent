// Telegram Agent Control Desk: 100% browser-side interactive showcase
const state = {
  mode: 'chat',
  activeThread: 'agent',
  threads: [
    {
      id: 'agent',
      name: 'Agent Bot',
      avatar: 'AB',
      avClass: 'av-sky',
      sub: 'Owner Allowlist Verified · Online',
      unread: 0,
      time: '09:41',
      messages: [
        {
          id: 'm1',
          sender: 'bot',
          text: 'Standalone single-owner Telegram bot online. Use /ask, /think, /task, /clear, or tap Send partner summary to test an inline approval card. (For multi-channel project rooms, see Discord Agent Desk.)',
          time: '09:30',
        },
        {
          id: 'm2',
          sender: 'user',
          text: '/task review quarterly backup checklist',
          time: '09:35',
        },
        {
          id: 'm3',
          sender: 'bot',
          text: 'Saved task #T-208: "review quarterly backup checklist" to local task list (0 LLM tokens).',
          time: '09:35',
        },
      ],
    },
    {
      id: 'approvals',
      name: 'Approvals Log',
      avatar: 'AL',
      avClass: 'av-emerald',
      sub: 'Explicit Owner Tap Required',
      unread: 1,
      time: '09:20',
      messages: [
        {
          id: 'a1',
          sender: 'bot',
          text: 'Action #AP-104: Send weekly build digest email to the project team. Status: Approved by Owner at 09:20 IST.',
          time: '09:20',
        },
      ],
    },
    {
      id: 'tasks',
      name: 'Task Queue',
      avatar: 'TQ',
      avClass: 'av-amber',
      sub: 'Zero-LLM /task Intake',
      unread: 0,
      time: '09:35',
      messages: [
        {
          id: 'b1',
          sender: 'bot',
          text: 'Open tasks: 1. Review quarterly backup checklist (#T-208). 2. Prepare weekly architecture summary. 3. Check cloud disk usage (42%).',
          time: '09:35',
        },
      ],
    },
  ],
  allowlist: [
    { id: '1001', label: 'Demo owner', status: 'ALLOWED' },
    { id: '2001', label: 'Unknown Public Group #2001', status: 'BLOCKED' },
    { id: '2002', label: 'Unverified Forward Bot', status: 'BLOCKED' },
  ],
  auditLog: [
    { type: 'green', label: 'Approved Action #AP-104: Weekly build digest email', time: '09:20 IST' },
    { type: 'green', label: 'Allowed Command /task from Owner ID 1001 (0 tokens)', time: '09:35 IST' },
    { type: 'red', label: 'Blocked /jobs request from Unknown ID 2001', time: '09:12 IST' },
    { type: 'red', label: 'Blocked forwarded command from Unverified ID 2002', time: '08:48 IST' },
  ],
  stats: {
    approved: 2,
    blocked: 2,
    pending: 0,
  },
};

let msgCounter = 100;

function nowTime() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function renderThreads() {
  const list = document.getElementById('tg-thread-list');
  list.innerHTML = state.threads
    .map((t) => {
      const lastMsg = t.messages[t.messages.length - 1];
      const active = t.id === state.activeThread;
      return `
        <button type="button" class="tg-thread-btn ${active ? 'is-active' : ''}" data-thread-id="${t.id}">
          <span class="tg-avatar ${t.avClass}">${t.avatar}</span>
          <span class="tg-thread-info">
            <span class="tg-thread-top">
              <span class="tg-thread-name">${t.name}</span>
              <span class="tg-thread-time">${lastMsg ? lastMsg.time : t.time}</span>
            </span>
            <span class="tg-thread-preview">${lastMsg ? lastMsg.text : ''}</span>
          </span>
          ${t.unread > 0 ? `<span class="tg-unread">${t.unread}</span>` : ''}
        </button>
      `;
    })
    .join('');
}

function renderChat() {
  const thread = state.threads.find((t) => t.id === state.activeThread);
  document.getElementById('tg-chat-header').innerHTML = `
    <div>
      <div class="tg-chat-title">${thread.name}</div>
      <div class="tg-chat-sub">${thread.sub}</div>
    </div>
    <span class="tg-gate-pill">ID 1001</span>
  `;

  const container = document.getElementById('tg-messages');
  container.innerHTML = thread.messages
    .map((m) => {
      let approvalHtml = '';
      if (m.approval) {
        if (m.approval.status === 'pending') {
          approvalHtml = `
            <div class="inline-approval-card">
              <div class="inline-approval-title">${m.approval.title}</div>
              <div class="inline-approval-body">${m.approval.body}</div>
              <div class="inline-btn-row">
                <button type="button" class="inline-btn inline-approve" data-approval-id="${m.id}" data-decision="approved">Approve</button>
                <button type="button" class="inline-btn inline-decline" data-approval-id="${m.id}" data-decision="declined">Decline</button>
              </div>
            </div>
          `;
        } else if (m.approval.status === 'approved') {
          approvalHtml = `
            <div class="inline-approval-card">
              <div class="inline-approval-title">${m.approval.title}</div>
              <div class="inline-approval-body">${m.approval.body}</div>
              <span class="inline-state-pill state-approved">Approved by Owner</span>
            </div>
          `;
        } else {
          approvalHtml = `
            <div class="inline-approval-card">
              <div class="inline-approval-title">${m.approval.title}</div>
              <div class="inline-approval-body">${m.approval.body}</div>
              <span class="inline-state-pill state-declined">Declined by Owner</span>
            </div>
          `;
        }
      }

      return `
        <div class="msg-row ${m.sender === 'user' ? 'is-user' : 'is-bot'}">
          <div class="msg-bubble">
            <div>${m.text}</div>
            ${approvalHtml}
          </div>
          <div class="msg-meta">${m.time} ${m.sender === 'user' ? '✓✓' : ''}</div>
        </div>
      `;
    })
    .join('');

  container.scrollTop = container.scrollHeight;
}

function renderAudit() {
  document.getElementById('allowlist-rows').innerHTML = state.allowlist
    .map(
      (a) => `
      <div class="allowlist-row">
        <div>
          <div class="allowlist-id">${a.id}</div>
          <div class="allowlist-desc">${a.label}</div>
        </div>
        <span class="audit-badge ${a.status === 'ALLOWED' ? 'badge-green' : 'badge-red'}">${a.status}</span>
      </div>
    `
    )
    .join('');

  document.getElementById('stat-approved').textContent = String(state.stats.approved);
  document.getElementById('stat-blocked').textContent = String(state.stats.blocked);
  document.getElementById('stat-pending').textContent = String(state.stats.pending);

  document.getElementById('audit-log-list').innerHTML = state.auditLog
    .map(
      (item) => `
      <div class="audit-log-item ${item.type === 'green' ? 'log-green' : 'log-red'}">
        <div class="audit-log-msg">${item.label}</div>
        <div class="audit-log-time">${item.time}</div>
      </div>
    `
    )
    .join('');
}

function appendBotReply(cmd) {
  const thread = state.threads.find((t) => t.id === 'agent');
  state.activeThread = 'agent';
  const t = nowTime();

  if (cmd === 'tier0') {
    thread.messages.push({ id: `u${++msgCounter}`, sender: 'user', text: 'show my tasks', time: t });
    thread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: '[Local · 14 ms · 0 LLM tokens · tasks] Tasks: 1. Review People Graph PR. 2. Sync cloud backup check. 3. Prepare weekly architecture summary.',
      time: t,
    });
    state.auditLog.unshift({ type: 'green', label: 'Local fast answer (tasks, 0 tokens, <300 ms) for Owner ID 1001', time: `${t} IST` });
  } else if (cmd === '/ask') {
    thread.messages.push({ id: `u${++msgCounter}`, sender: 'user', text: '/ask What is on my schedule before 4 PM?', time: t });
    thread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: 'Before 16:00 IST: 11:00 Review People Graph showcase, 14:30 Sync cloud backup check, 16:00 Project review call.',
      time: t,
    });
    state.auditLog.unshift({ type: 'green', label: 'Allowed /ask from Owner ID 1001', time: `${t} IST` });
  } else if (cmd === '/think') {
    thread.messages.push({ id: `u${++msgCounter}`, sender: 'user', text: '/think Compare SQLite vs JSONL for the local approval queue.', time: t });
    thread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: 'Trade-off: JSONL is simpler to inspect and sync across Drive, while SQLite prevents write races under concurrent workers. Current setup keeps JSONL for human trails and a lockfile for writes.',
      time: t,
    });
    state.auditLog.unshift({ type: 'green', label: 'Allowed /think from Owner ID 1001', time: `${t} IST` });
  } else if (cmd === '/task') {
    thread.messages.push({ id: `u${++msgCounter}`, sender: 'user', text: '/task verify backup retention script', time: t });
    thread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: 'Added task #T-209: "verify backup retention script" directly to your local task list (0 LLM tokens).',
      time: t,
    });
    state.auditLog.unshift({ type: 'green', label: 'Allowed /task from Owner ID 1001 (0 tokens)', time: `${t} IST` });
  } else if (cmd === '/clear') {
    thread.messages = [
      {
        id: `b${++msgCounter}`,
        sender: 'bot',
        text: 'Conversation context cleared. Next prompt starts with a clean slate while your saved tasks and audit log remain intact.',
        time: t,
      },
    ];
    state.auditLog.unshift({ type: 'green', label: 'Allowed /clear from Owner ID 1001 (thread reset)', time: `${t} IST` });
  } else if (cmd === 'partner') {
    thread.messages.push({ id: `u${++msgCounter}`, sender: 'user', text: 'Send partner summary', time: t });
    state.stats.pending += 1;
    thread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: 'Outward message paused at the approval gate. Confirm below before sending:',
      time: t,
      approval: {
        title: 'Approval #AP-105 · Outbound Email',
        body: 'To: Demo partner. Subject: Weekly architecture summary and next steps.',
        status: 'pending',
      },
    });
  } else {
    const clean = String(cmd || '').trim();
    const mutating = /\b(fix|send|update|create|delete|remove|edit|add|why|change|run|build|deploy|book|pay|cancel|approve|decline|complete|done|buy|debug)\b/i;
    const isTier0 = clean.length <= 60 && !clean.includes('||') && !mutating.test(clean) && (
      /\b(status|health|heartbeat|sync)\b/i.test(clean) ||
      (/\b(tasks?|todos?|to-do)\b/i.test(clean) && /\b(list|show|what|read|check|my|open)\b/i.test(clean)) ||
      (/\b(jobs?|queue|running)\b/i.test(clean) && /\b(list|show|what|active|recent|status|check)\b/i.test(clean)) ||
      (/\b(audit|events?|trail|log)\b/i.test(clean) && /\b(tail|last|recent|show|what|list|check)\b/i.test(clean))
    );
    thread.messages.push({ id: `u${++msgCounter}`, sender: 'user', text: cmd, time: t });
    if (isTier0) {
      thread.messages.push({
        id: `b${++msgCounter}`,
        sender: 'bot',
        text: `[Local · 14 ms · 0 LLM tokens] Local read-only lookup matched "${clean}" without waking an LLM.`,
        time: t,
      });
      state.auditLog.unshift({ type: 'green', label: `Local fast answer (0 tokens, <300 ms) for Owner ID 1001`, time: `${t} IST` });
    } else {
      thread.messages.push({
        id: `b${++msgCounter}`,
        sender: 'bot',
        text: `Received "${cmd}" from verified Owner ID 1001. Routed to local workspace with zero outward side effects.`,
        time: t,
      });
      state.auditLog.unshift({ type: 'green', label: `Allowed message from Owner ID 1001`, time: `${t} IST` });
    }
  }

  renderThreads();
  renderChat();
  renderAudit();
}

function handleApprovalDecision(msgId, decision) {
  const agentThread = state.threads.find((t) => t.id === 'agent');
  const approvalsThread = state.threads.find((t) => t.id === 'approvals');
  const msg = agentThread.messages.find((m) => m.id === msgId);
  if (!msg || !msg.approval || msg.approval.status !== 'pending') return;

  msg.approval.status = decision;
  state.stats.pending = Math.max(0, state.stats.pending - 1);
  const t = nowTime();

  if (decision === 'approved') {
    state.stats.approved += 1;
    agentThread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: 'Confirmed. Partner summary sent to the demo partner and recorded in Approvals Log.',
      time: t,
    });
    approvalsThread.messages.push({
      id: `al${++msgCounter}`,
      sender: 'bot',
      text: `${msg.approval.title}: Approved by Owner at ${t} IST.`,
      time: t,
    });
    approvalsThread.unread += 1;
    state.auditLog.unshift({ type: 'green', label: `Approved ${msg.approval.title}`, time: `${t} IST` });
  } else {
    state.stats.blocked += 1;
    agentThread.messages.push({
      id: `b${++msgCounter}`,
      sender: 'bot',
      text: 'Declined. Draft discarded and nothing was sent.',
      time: t,
    });
    approvalsThread.messages.push({
      id: `al${++msgCounter}`,
      sender: 'bot',
      text: `${msg.approval.title}: Declined by Owner at ${t} IST.`,
      time: t,
    });
    approvalsThread.unread += 1;
    state.auditLog.unshift({ type: 'red', label: `Declined ${msg.approval.title}`, time: `${t} IST` });
  }

  renderThreads();
  renderChat();
  renderAudit();
}

function init() {
  renderThreads();
  renderChat();
  renderAudit();

  // Mode tabs (Desktop & Mobile)
  document.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      document.querySelectorAll('.mode-tab').forEach((b) => {
        const active = b.dataset.mode === state.mode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.getElementById('view-chat').classList.toggle('is-active', state.mode === 'chat');
      document.getElementById('view-audit').classList.toggle('is-active', state.mode === 'audit');
    });
  });

  // Thread switching
  document.getElementById('tg-thread-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-thread-id]');
    if (!btn) return;
    state.activeThread = btn.dataset.threadId;
    const thread = state.threads.find((t) => t.id === state.activeThread);
    if (thread) thread.unread = 0;
    renderThreads();
    renderChat();
  });

  // Command chips
  document.querySelectorAll('[data-cmd]').forEach((chip) => {
    chip.addEventListener('click', () => {
      appendBotReply(chip.dataset.cmd);
    });
  });

  // Custom form input
  document.getElementById('tg-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('tg-input');
    const val = input.value.trim();
    if (!val) return;
    input.value = '';
    appendBotReply(val);
  });

  // Inline Approve / Decline clicks inside chat
  document.getElementById('tg-messages').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-approval-id]');
    if (!btn) return;
    handleApprovalDecision(btn.dataset.approvalId, btn.dataset.decision);
  });

  // Allowlist simulation buttons
  document.getElementById('sim-allow-btn').addEventListener('click', () => {
    const t = nowTime();
    state.stats.approved += 1;
    state.auditLog.unshift({ type: 'green', label: 'Simulated check: Owner ID 1001 verified (ALLOWED)', time: `${t} IST` });
    renderAudit();
  });

  document.getElementById('sim-block-btn').addEventListener('click', () => {
    const t = nowTime();
    state.stats.blocked += 1;
    state.auditLog.unshift({ type: 'red', label: 'Simulated check: Unknown ID 2003 rejected at gate (BLOCKED)', time: `${t} IST` });
    renderAudit();
  });
}

init();
