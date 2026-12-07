import fs from 'node:fs';
import path from 'node:path';

const CLAIM_VERB_RX = /\b(?:done|fixed|verified|passed|passing|deployed|live|created|updated|removed|wired|sent|completed)\b/i;

export function checkProvenance(text) {
  const value = String(text || '');
  const counts = { W: 0, O: 0, A: 0 };
  const assumedClaims = [];

  for (const rawLine of value.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const matches = [...line.matchAll(/\[(W|O|A)\]/g)];
    if (!matches.length) continue;
    for (const m of matches) counts[m[1]] += 1;
    const hasWitnessedOrOwner = matches.some((m) => m[1] === 'W' || m[1] === 'O');
    const hasAssumed = matches.some((m) => m[1] === 'A');
    if (hasAssumed && !hasWitnessedOrOwner && CLAIM_VERB_RX.test(line)) {
      assumedClaims.push(line);
    }
  }

  return { ok: assumedClaims.length === 0, counts, assumedClaims };
}

/**
 * Lightweight output readback gate for completed bot replies.
 * Flags [A] assumed completion claims and missing claimed local file paths.
 */
export function verifyReplyResult(text, { workspaceRoot } = {}) {
  const value = String(text || '');
  const provenance = checkProvenance(value);
  const missingFiles = [];

  if (workspaceRoot) {
    const rx = /\b((?:src|scripts|test|docs|config|lib)\/[A-Za-z0-9_.\-\/]+\.(?:md|cjs|mjs|js|ts|py|json))\b/g;
    const seen = new Set();
    let match;
    while ((match = rx.exec(value)) !== null) seen.add(match[1]);
    for (const rel of seen) {
      const abs = path.resolve(workspaceRoot, rel);
      if (!fs.existsSync(abs)) missingFiles.push(rel);
    }
  }

  const issues = [];
  if (provenance.assumedClaims.length > 0) {
    issues.push(`unverified [A] completion claim (${provenance.assumedClaims.length})`);
  }
  if (missingFiles.length > 0) {
    issues.push(`missing claimed file(s): ${missingFiles.join(', ')}`);
  }

  return {
    ok: issues.length === 0,
    provenance,
    missingFiles,
    issues,
    warning: issues.length ? `[Result Gate] Check before trusting: ${issues.join('; ')}` : '',
  };
}
