#!/usr/bin/env node
// UserPromptSubmit hook: run the backlog sync's PLAN phase before the prompt is answered, so
// the model starts from the real drift state instead of a stale assumption about the backlog.
//
// Read-only by design. It never runs `--apply`: creating or editing GitHub Issues is a
// shared-state write that requires explicit confirmation, and a hook fires with no chance to
// ask. The hook tells you what drifted; `/scrum-agent:sync-backlog` is what changes anything.
//
// Cheap by design too — it fires on every prompt, so it bails out early unless all of:
//   * the prompt is backlog-shaped,
//   * a backlog directory exists,
//   * `gh` is installed and authenticated,
//   * the cached plan is older than TTL, or a backlog file changed since it was made.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const TTL_MS = 120000;      // one network round-trip per 2 minutes of backlog conversation
const TIMEOUT_MS = 20000;   // never make the user wait on a slow API call
const BACKLOG_DIRS = ['docs/backlog', 'docs/product/backlog', 'docs/product', 'backlog', '.backlog'];
const TRIGGER = /\bbacklog\b|user stor|historias? de usuario|\bepics?\b|[eé]picas?\b|\bfeature file\b|sprint|refine|groom|refinamiento|refinar|acceptance criteri|criterios? de aceptaci|story point|puntos de historia|\bscrum\b|\bissues?\b|\bincidencias?\b|\bgh\b|estimat|estimar|estimaci/i;

function readInput(cb) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => { try { cb(JSON.parse(raw)); } catch { process.exit(0); } });
}

const quiet = () => process.exit(0);

function findBacklog(root) {
  for (const d of BACKLOG_DIRS) {
    const full = path.join(root, d);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) return d;
  }
  return null;
}

function ghReady() {
  try {
    execFileSync('gh', ['auth', 'status'], { stdio: 'ignore', timeout: 5000 });
    return true;
  } catch { return false; }
}

function cacheFile(root) {
  const key = crypto.createHash('sha256').update(root).digest('hex').slice(0, 12);
  return path.join(os.tmpdir(), `scrum-agent-presync-${key}.json`);
}

function newestChange(dir) {
  let newest = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    newest = Math.max(newest, e.isDirectory() ? newestChange(full) : fs.statSync(full).mtimeMs);
  }
  return newest;
}

function summarize(plan, dir) {
  const counts = {};
  for (const i of plan.items) counts[i.state] = (counts[i.state] || 0) + 1;
  const NEEDS_HUMAN = new Set(['conflict', 'remote-edit', 'missing', 'ambiguous', 'invalid', 'unverified']);
  const blocked = plan.items.filter((i) => NEEDS_HUMAN.has(i.state));
  const closed = plan.items.filter((i) => i.closedDrift);
  const reopened = plan.items.filter((i) => i.openDrift);
  const orphans = plan.orphans || [];

  const out = [
    '# Backlog sync state (auto-injected, read-only plan)',
    '',
    `Source of truth: \`${dir}/\` — GitHub Issues are a projection of it. This snapshot is a`,
    'plan-phase result; nothing has been written to GitHub.',
    '',
    '| State | Count | Meaning |',
    '|---|---|---|',
  ];
  const MEANING = {
    create: 'in files, no issue yet',
    'local-edit': 'file changed — issue is behind',
    'remote-edit': 'issue body edited in GitHub — do not overwrite without review',
    conflict: 'both sides changed — needs a human decision',
    'in-sync': 'identical',
    adopt: 'paired and identical — first sync records the link',
    missing: 'the linked issue no longer exists',
    ambiguous: 'several issues claim this id',
    invalid: 'broken item: duplicate id, unknown parent, or wrong issue link',
    unverified: 'can\'t rule out a duplicate: the issue list hit --limit',
  };
  for (const [k, v] of Object.entries(counts)) out.push(`| ${k} | ${v} | ${MEANING[k] || ''} |`);

  if (blocked.length) {
    out.push('', '**Needs a human before any write:**');
    for (const i of blocked) out.push(`- \`${i.id}\` (${i.state}) — ${i.file}${i.issue ? ` ↔ #${i.issue}` : ''}${i.reason ? `: ${i.reason}` : ''}`);
  }
  if (closed.length) {
    out.push('', '**Closed in GitHub but not marked done in the file** (GitHub owns state):');
    for (const i of closed) out.push(`- \`${i.id}\` — ${i.file}`);
  }
  if (reopened.length) {
    out.push('', '**Marked done in the file but open in GitHub** (GitHub owns state):');
    for (const i of reopened) out.push(`- \`${i.id}\` — ${i.file}`);
  }
  if (orphans.length) {
    out.push('', '**Open issues whose file is gone** (never closed automatically):');
    for (const o of orphans) out.push(`- \`${o.id}\` — #${o.number}`);
  }
  out.push('', 'To reconcile, run `/scrum-agent:sync-backlog`. Do not run `--apply` yourself without',
    'showing the plan and getting explicit confirmation first.');
  return out.join('\n') + '\n\n';
}

readInput((input) => {
  const prompt = String(input.prompt || '');
  if (!TRIGGER.test(prompt)) quiet();

  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const dir = findBacklog(root);
  if (!dir) quiet();

  const cache = cacheFile(root);
  let plan = null;
  try {
    const st = fs.statSync(cache);
    const fresh = Date.now() - st.mtimeMs < TTL_MS && newestChange(path.join(root, dir)) < st.mtimeMs;
    if (fresh) plan = JSON.parse(fs.readFileSync(cache, 'utf8'));
  } catch { /* no usable cache */ }

  if (!plan) {
    if (!ghReady()) quiet();   // unauthenticated: stay silent rather than nag every prompt
    try {
      const out = execFileSync(process.execPath,
        [path.join(__dirname, '..', 'scripts', 'backlog-sync.js'), '--dir', dir, '--json'],
        { cwd: root, encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024 });
      plan = JSON.parse(out);
      fs.writeFileSync(cache, JSON.stringify(plan), 'utf8');
    } catch (err) {
      // Exit code 1 just means "drift needs a human" — the JSON plan is still on stdout.
      const stdout = err && err.stdout ? String(err.stdout) : '';
      try { plan = JSON.parse(stdout); fs.writeFileSync(cache, JSON.stringify(plan), 'utf8'); } catch { quiet(); }
    }
  }

  if (!plan || !Array.isArray(plan.items) || !plan.items.length) quiet();

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: summarize(plan, dir) },
  }));
  process.exit(0);
});
