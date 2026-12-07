import { randomUUID } from 'node:crypto';

const PREFIX_RULES = [
  { kind: 'todo', storeKey: 'tasks', rx: /^(to\s+do|to-do|todo)(?:\s*:\s*|\s+)([\s\S]+)$/i },
  { kind: 'shopping', storeKey: 'shopping', rx: /^(shopping|buy)(?:\s*:\s*|\s+)([\s\S]+)$/i },
  { kind: 'reminder', storeKey: 'reminders', rx: /^(reminder|remind)(?:\s*:\s*|\s+)([\s\S]+)$/i },
  { kind: 'memory', storeKey: 'memories', rx: /^(remember\s+this|remember|memory)(?:\s*:\s*|\s+)([\s\S]+)$/i },
  { kind: 'correction', storeKey: 'corrections', rx: /^(correction|\/teach)(?:\s*:\s*|\s+)([\s\S]+)$/i },
];

export function parseIntakePrefix(text) {
  const raw = String(text ?? '');
  const trimmed = raw.trim();
  if (!trimmed) return { matched: false, kind: null, prefix: null, payload: '' };
  for (const rule of PREFIX_RULES) {
    const match = rule.rx.exec(trimmed);
    if (!match) continue;
    const payload = String(match[2] || '').trim();
    if (!payload) return { matched: false, kind: null, prefix: null, payload: '' };
    return {
      matched: true,
      kind: rule.kind,
      storeKey: rule.storeKey,
      prefix: match[1].toLowerCase().replace(/\s+/g, ' '),
      payload,
    };
  }
  return { matched: false, kind: null, prefix: null, payload: '' };
}

export function parseReminderCue(payload, nowMs = Date.now()) {
  let working = String(payload || '').trim().replace(/^me\s+to\s+/i, '').replace(/^me\s+/i, '').trim();
  let dueAt = null;

  const relMatch = /\bin\s+(\d+)\s*(min|mins|minute|minutes|hr|hrs|hour|hours|day|days)\b/i.exec(working);
  if (relMatch) {
    const amount = Number(relMatch[1]);
    const unit = relMatch[2].toLowerCase();
    const mult = unit.startsWith('d') ? 86_400_000 : unit.startsWith('h') ? 3_600_000 : 60_000;
    if (amount > 0) {
      dueAt = new Date(nowMs + amount * mult).toISOString();
      working = working.replace(relMatch[0], ' ');
    }
  }

  if (!dueAt) {
    const isoMatch = /(?:\bon\s+)?\b(\d{4}-\d{2}-\d{2})\b/.exec(working);
    if (isoMatch) {
      dueAt = isoMatch[1];
      working = working.replace(isoMatch[0], ' ');
    } else if (/\btomorrow\b/i.test(working)) {
      dueAt = new Date(nowMs + 86_400_000).toISOString().slice(0, 10);
      working = working.replace(/\b(?:on\s+)?tomorrow\b/i, ' ');
    } else if (/\btoday\b/i.test(working)) {
      dueAt = new Date(nowMs).toISOString().slice(0, 10);
      working = working.replace(/\b(?:on\s+)?today\b/i, ' ');
    }
  }

  const title = working.replace(/\s+/g, ' ').replace(/^[:,\-\s]+|[:,\-\s]+$/g, '').trim() || String(payload || '').trim();
  return { title, dueAt };
}

/**
 * Execute deterministic zero-LLM intake capture directly against the local Store.
 */
export function executeIntakePrefix(text, { store, chatId, now = Date.now } = {}) {
  const parsed = parseIntakePrefix(text);
  if (!parsed.matched || !store) return null;

  const nowMs = typeof now === 'function' ? now() : Number(now) || Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const list = store.read(parsed.storeKey, []);

  if (parsed.kind === 'reminder') {
    const cue = parseReminderCue(parsed.payload, nowMs);
    const item = { id: randomUUID(), text: cue.title, dueAt: cue.dueAt, createdAt };
    list.push(item);
    store.write(parsed.storeKey, list);
    store.audit('intake_prefix', { kind: parsed.kind, chatId: String(chatId ?? ''), id: item.id });
    const dueLabel = cue.dueAt ? ` (due ${cue.dueAt})` : '';
    return {
      tier: 0,
      kind: parsed.kind,
      item,
      reply: `[Intake · 0 tokens · reminder]\nSaved reminder: ${item.text}${dueLabel}`,
    };
  }

  const item = { id: randomUUID(), text: parsed.payload, createdAt };
  list.push(item);
  store.write(parsed.storeKey, list);
  store.audit('intake_prefix', { kind: parsed.kind, chatId: String(chatId ?? ''), id: item.id });

  const labels = {
    todo: 'Added to tasks',
    shopping: 'Added to shopping list',
    memory: 'Saved to local notes',
    correction: 'Recorded correction',
  };
  return {
    tier: 0,
    kind: parsed.kind,
    item,
    reply: `[Intake · 0 tokens · ${parsed.kind}]\n${labels[parsed.kind] || 'Saved'}: ${item.text}`,
  };
}
