#!/usr/bin/env node
// Deterministic backlog <-> GitHub Issues sync engine.
//
// Files under <backlog-dir> are the source of truth for the SPEC (title/body/labels/links);
// GitHub owns WORKFLOW (issue number, open/closed, ticked checkboxes, assignee, milestone,
// comments). Neither side owns a field the other writes -- see AGENTS.md "Field ownership".
//
// Body drift is detected with a three-way check against `synced_hash` (the hash of the projected
// body at the last successful sync, i.e. the common ancestor). Checkbox ticks are ignored, so
// ticking a box in an issue is not an edit:
//
//   file == hash, issue == hash  -> in-sync      (skip)
//   file != hash, issue == hash  -> local-edit   (push file -> issue)
//   file == hash, issue != hash  -> remote-edit  (blocked until a human picks a side)
//   file != hash, issue != hash  -> conflict     (blocked until a human picks a side)
//
// Title and labels are file-owned and compared directly, so changing them is a local-edit.
//
// Nothing a human should decide happens by default: anything uncertain lands in a blocked state
// (see BLOCKED), which --apply skips unless --accept-file/--accept-issue names that item.
//
// Plan mode (default) is read-only and is what CI runs. --apply performs writes.
// Exit codes: 0 clean, 1 items need a human, 2 execution error.
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const MARKER = (id) => `<!-- scrum-agent:id=${id} -->`;
const MARKER_RE = /<!--\s*scrum-agent:id=([A-Za-z]+-\d+)\s*-->\s*$/;
const TYPE_ORDER = ['epic', 'feature', 'user-story', 'bug', 'spike'];
const TYPE_LABEL = { epic: 'epic', feature: 'feature', 'user-story': 'user-story', bug: 'bug', spike: 'spike' };
const ISSUE_FIELDS = 'number,title,body,state,url,labels,author';
const BLOCKED = new Set(['conflict', 'remote-edit', 'missing', 'ambiguous', 'invalid', 'unverified']);
const ACCEPTABLE = new Set(['conflict', 'remote-edit']);

// ---- args ------------------------------------------------------------------
const idList = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

function parseArgs(argv) {
  const a = { dir: 'docs/backlog', repo: '', apply: false, json: false, createLabels: false, limit: 1000, only: [], acceptFile: [], acceptIssue: [] };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--apply') a.apply = true;
    else if (v === '--json') a.json = true;
    else if (v === '--create-labels') a.createLabels = true;
    else if (v === '--dir') a.dir = argv[++i];
    else if (v === '--repo') a.repo = argv[++i];
    else if (v === '--limit') a.limit = parseInt(argv[++i], 10) || 1000;
    else if (v === '--only') a.only = idList(argv[++i]);
    else if (v === '--accept-file') a.acceptFile = idList(argv[++i]);
    else if (v === '--accept-issue') a.acceptIssue = idList(argv[++i]);
    else if (v === '-h' || v === '--help') a.help = true;
    else throw new Error(`unknown argument: ${v}`);
  }
  return a;
}

const USAGE = `
backlog-sync.js — project a markdown backlog onto GitHub Issues (and detect drift)

  node backlog-sync.js [--dir docs/backlog] [--repo owner/name] [--apply]
                       [--only IDS] [--accept-file IDS] [--accept-issue IDS]
                       [--json] [--create-labels] [--limit N]

  (default)           plan only: classify every item, print the table, write nothing
  --apply             perform creates/updates; skips every blocked item
  --only IDS          with --apply, write only these items (comma-separated)
  --accept-file IDS   with --apply, resolve conflict/remote-edit: the file wins
  --accept-issue IDS  with --apply, resolve conflict/remote-edit: the issue body is copied
                      into the file. It's someone else's text, so review it first.
  --create-labels     create missing labels instead of skipping them
  --limit N           issues to read (default 1000). Reaching it blocks creates, because a
                      duplicate can no longer be ruled out.
  --json              machine-readable plan on stdout

Exit: 0 = clean, 1 = items need a human, 2 = error.
`;

// ---- gh --------------------------------------------------------------------
function gh(args, opts = {}) {
  // execFile with an argv array: no shell, so nothing in a title/body can be interpreted.
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

function ghJSON(args) {
  const out = gh(args).trim();
  return out ? JSON.parse(out) : null;
}

// An issue outside the listed window, or null only when GitHub says it doesn't exist. Any other
// failure (network, auth) must surface: treating it as "gone" would invent a missing issue.
function viewIssue(number, repoArgs) {
  try {
    return ghJSON(['issue', 'view', String(number), ...repoArgs, '--json', ISSUE_FIELDS]);
  } catch (err) {
    if (/could not resolve to an issue/i.test(`${err.stderr || ''} ${err.message || ''}`)) return null;
    throw err;
  }
}

// ---- frontmatter -----------------------------------------------------------
// Deliberately a small, schema-specific parser rather than a YAML dependency: the frontmatter
// shape is fixed by AGENTS.md and the script must run with zero installs in CI.
function parseScalar(raw) {
  const v = raw.trim();
  const quoted = v.match(/^(['"])(.*?)\1(\s+#.*)?$/);
  if (quoted) return quoted[2];
  // A comment is `#` at the start or after whitespace, then whitespace or nothing, so an
  // unquoted `Fix crash on order #123` keeps its number.
  return v.replace(/(^|\s+)#(\s.*)?$/, '').trim();
}

function splitFrontmatter(raw) {
  const text = raw.replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) return { fm: null, fmText: '', body: text };
  const end = text.indexOf('\n---', 4);
  if (end === -1) return { fm: null, fmText: '', body: text };
  const fmText = text.slice(4, end);
  const body = text.slice(end + 4).replace(/^\n/, '');
  const fm = {};
  const lines = fmText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    const val = parseScalar(m[2]);
    if (val.startsWith('[') && val.endsWith(']')) {
      fm[key] = val.slice(1, -1).split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    } else if (val === '' && /^\s*-\s+/.test(lines[i + 1] || '')) {
      const list = [];
      while (/^\s*-\s+/.test(lines[i + 1] || '')) list.push(parseScalar(lines[++i].replace(/^\s*-\s+/, '')));
      fm[key] = list;
    } else {
      fm[key] = val;
    }
  }
  return { fm, fmText, body };
}

function updateFrontmatter(raw, updates) {
  const text = raw.replace(/\r\n/g, '\n');
  const end = text.indexOf('\n---', 4);
  if (!text.startsWith('---\n') || end === -1) throw new Error('cannot update frontmatter: none found');
  let fmText = text.slice(4, end);
  for (const [key, value] of Object.entries(updates)) {
    const re = new RegExp(`^${key}:.*$`, 'm');
    const line = `${key}: ${Array.isArray(value) ? `[${value.join(', ')}]` : value}`;
    fmText = re.test(fmText) ? fmText.replace(re, () => line) : `${fmText.replace(/\n$/, '')}\n${line}`;
  }
  return `---\n${fmText}\n---${text.slice(end + 4)}`;
}

function replaceBody(raw, body) {
  const text = raw.replace(/\r\n/g, '\n');
  const end = text.indexOf('\n---', 4);
  return `${text.slice(0, end + 4)}\n\n${normalize(body)}\n`;
}

// ---- projection ------------------------------------------------------------
const normalize = (s) => s.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
const CHECKBOX = /^(\s*[-*+]\s+\[)[ xX](\]\s?)(.*)$/;
// Ticks are workflow, not spec: a checkbox hashes the same whether it's ticked or not.
const unticked = (s) => s.split('\n').map((l) => l.replace(CHECKBOX, '$1 $2$3')).join('\n');
const hashOf = (s) => crypto.createHash('sha256').update(unticked(normalize(s))).digest('hex').slice(0, 8);

// The issue body is a pure function of the file + the parent's issue number, so the same input
// always hashes the same way. Anything non-deterministic here would break drift detection.
function projectBody(item, parentNumber) {
  const parts = [];
  if (item.fm.parent) {
    parts.push(parentNumber ? `Parent: #${parentNumber} (${item.fm.parent})` : `Parent: ${item.fm.parent}`);
    parts.push('');
  }
  parts.push(normalize(item.body));
  parts.push('');
  parts.push('---');
  parts.push(`_Synced from \`${item.relPath}\` by scrum-agent. Edit the file, not this issue body._`);
  parts.push(MARKER(item.fm.id));
  return parts.join('\n');
}

// The inverse of projectBody, for --accept-issue: what the issue says the item's body is.
function extractBody(issueBody, hasParent) {
  let s = normalize(issueBody)
    .replace(/\n*---\n_Synced from [^\n]*\n<!--\s*scrum-agent:id=[^>]*-->$/, '')
    .replace(/\n*<!--\s*scrum-agent:id=[^>]*-->$/, '');
  if (hasParent) s = s.replace(/^Parent: [^\n]*\n+/, '');
  return normalize(s);
}

// A file push must not undo what the team ticked in GitHub.
function carryChecks(body, issueBody) {
  const ticked = new Set();
  for (const l of (issueBody || '').replace(/\r\n/g, '\n').split('\n')) {
    const m = l.match(CHECKBOX);
    if (m && /\[[xX]\]/.test(l)) ticked.add(m[3].trim());
  }
  return body.split('\n').map((l) => {
    const m = l.match(CHECKBOX);
    return m && ticked.has(m[3].trim()) ? `${m[1]}x${m[2]}${m[3]}` : l;
  }).join('\n');
}

function labelsFor(item) {
  const out = new Set();
  if (TYPE_LABEL[item.fm.type]) out.add(TYPE_LABEL[item.fm.type]);
  for (const l of Array.isArray(item.fm.labels) ? item.fm.labels : []) out.add(l);
  if (item.fm.points) out.add(`points/${item.fm.points}`);
  return [...out];
}

const issueLabels = (issue) => (issue.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
const titleOf = (item) => item.fm.title || item.fm.id;

// Labels this item put on the issue earlier and no longer wants. Labels it never set stay.
function staleLabels(item, issue) {
  const want = new Set(labelsFor(item));
  const synced = Array.isArray(item.fm.synced_labels) ? item.fm.synced_labels : [];
  return issueLabels(issue).filter((l) => !want.has(l) && (/^points\//.test(l) || synced.includes(l)));
}

const usableLabels = (item, opts) => labelsFor(item)
  .filter((l) => !opts.knownLabels || opts.createLabels || opts.knownLabels.has(l));

function metaDrift(item, issue, opts) {
  if (titleOf(item) !== issue.title) return 'title changed';
  const have = new Set(issueLabels(issue));
  if (usableLabels(item, opts).some((l) => !have.has(l)) || staleLabels(item, issue).length) return 'labels changed';
  return null;
}

// ---- collect ---------------------------------------------------------------
// Relative to the repo root, not the working directory: this path is part of the hashed body, so
// it must not change with where the engine happens to run from.
function repoRoot(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    if (path.dirname(d) === d) return path.dirname(dir);
  }
}

function collectItems(dir) {
  const root = repoRoot(dir);
  const items = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (!entry.name.endsWith('.md') || entry.name === 'README.md') continue;
      const raw = fs.readFileSync(full, 'utf8');
      const { fm, body } = splitFrontmatter(raw);
      if (!fm || !fm.id || !fm.type) continue;              // not a backlog item
      if (!TYPE_ORDER.includes(fm.type)) continue;          // sprints are not issues
      items.push({ path: full, relPath: path.relative(root, full).replace(/\\/g, '/'), raw, fm, body });
    }
  };
  walk(dir);
  // Parents before children so a child can embed its parent's real issue number in one pass.
  items.sort((a, b) => TYPE_ORDER.indexOf(a.fm.type) - TYPE_ORDER.indexOf(b.fm.type) || a.fm.id.localeCompare(b.fm.id));
  return items;
}

// Broken input gets reported, not guessed around. Keyed by file: duplicates share an id.
function validate(items) {
  const invalid = new Map();
  const ids = new Map();
  for (const it of items) ids.set(it.fm.id, (ids.get(it.fm.id) || 0) + 1);
  for (const it of items) {
    if (ids.get(it.fm.id) > 1) invalid.set(it.path, `id ${it.fm.id} is used by ${ids.get(it.fm.id)} files`);
    else if (it.fm.parent && !ids.has(it.fm.parent)) invalid.set(it.path, `parent ${it.fm.parent} doesn't exist`);
  }
  return invalid;
}

// ---- classify --------------------------------------------------------------
function classify(items, issues, opts = {}) {
  const byNumber = new Map(issues.map((i) => [String(i.number), i]));
  const claims = new Map();
  for (const i of issues) {
    const m = (i.body || '').match(MARKER_RE);
    if (m) claims.set(m[1], [...(claims.get(m[1]) || []), i]);
  }
  const invalid = opts.invalid || new Map();

  // Pair everything first: a child's body embeds its parent's number, wherever that came from.
  const paired = items.map((item) => {
    const n = item.fm.github_number ? String(item.fm.github_number) : '';
    if (n) return { item, issue: byNumber.get(n) || null, pairedBy: 'number' };
    const claimants = claims.get(item.fm.id) || [];
    return { item, issue: claimants.length === 1 ? claimants[0] : null, pairedBy: 'marker', claimants };
  });
  const numberById = new Map();
  for (const { item, issue } of paired) if (issue) numberById.set(item.fm.id, String(issue.number));

  return paired.map(({ item, issue, pairedBy, claimants }) => {
    const parentNumber = item.fm.parent ? numberById.get(item.fm.parent) || null : null;
    const body = projectBody(item, parentNumber);
    const fileHash = hashOf(body);
    const issueHash = issue ? hashOf(issue.body || '') : null;
    const ancestor = item.fm.synced_hash || null;
    const foreignMarker = issue && pairedBy === 'number' && ((issue.body || '').match(MARKER_RE) || [])[1];
    let state;
    let reason = null;

    if (invalid.has(item.path)) { state = 'invalid'; reason = invalid.get(item.path); }
    else if (foreignMarker && foreignMarker !== item.fm.id) {
      state = 'invalid'; reason = `github_number ${issue.number} belongs to ${foreignMarker}`;
    } else if (claimants && claimants.length > 1) {
      state = 'ambiguous'; reason = `claimed by issues ${claimants.map((c) => `#${c.number}`).join(', ')}`;
    } else if (!issue && item.fm.github_number) {
      state = 'missing'; reason = `issue #${item.fm.github_number} no longer exists; to recreate it, remove github_number from the file`;
    } else if (!issue) {
      state = opts.truncated ? 'unverified' : 'create';
      if (opts.truncated) reason = 'the issue list hit --limit, so a duplicate can\'t be ruled out; raise it';
    } else if (!ancestor) {
      // No common ancestor: identical is safe to pair, anything else can't be judged.
      state = fileHash === issueHash ? 'adopt' : 'conflict';
      if (state === 'conflict') reason = 'never synced from this file, and the issue body differs';
    } else if (fileHash === ancestor && issueHash === ancestor) state = 'in-sync';
    else if (fileHash !== ancestor && issueHash === ancestor) state = 'local-edit';
    else if (fileHash === ancestor && issueHash !== ancestor) state = 'remote-edit';
    else state = fileHash === issueHash ? 'in-sync' : 'conflict';

    if (state === 'in-sync' && issue) {
      const meta = metaDrift(item, issue, opts);
      if (meta) { state = 'local-edit'; reason = meta; }
    }

    // GitHub owns open/closed: a closed issue pulls the file's state to done, never the reverse.
    const closedDrift = !!issue && issue.state === 'CLOSED' && item.fm.state !== 'done';
    const openDrift = !!issue && issue.state === 'OPEN' && item.fm.state === 'done';

    // Nothing to send to GitHub, but the file's sync fields are behind. Writing them is what
    // keeps a later edit from looking like a conflict.
    const wantedSynced = usableLabels(item, opts).sort().join(',');
    const haveSynced = (Array.isArray(item.fm.synced_labels) ? [...item.fm.synced_labels].sort() : []).join(',');
    const refresh = !!issue && (state === 'adopt' || state === 'in-sync')
      && (ancestor !== fileHash || String(item.fm.github_number || '') !== String(issue.number) || wantedSynced !== haveSynced);

    return { item, issue, pairedBy, parentNumber, body, fileHash, issueHash, ancestor, state, reason, closedDrift, openDrift, refresh, labels: labelsFor(item) };
  });
}

// Open issues carrying our marker whose item is gone. Only ever reported, never closed.
function findOrphans(items, issues) {
  const ids = new Set(items.map((i) => i.fm.id));
  const out = [];
  for (const i of issues) {
    const m = (i.body || '').match(MARKER_RE);
    if (m && !ids.has(m[1]) && i.state === 'OPEN') out.push({ id: m[1], number: i.number, title: i.title, url: i.url });
  }
  return out;
}

// ---- apply -----------------------------------------------------------------
function withTempBody(body, fn) {
  const f = path.join(os.tmpdir(), `scrum-agent-${crypto.randomBytes(6).toString('hex')}.md`);
  fs.writeFileSync(f, body, 'utf8');
  try { return fn(f); } finally { try { fs.unlinkSync(f); } catch { /* best effort */ } }
}

function writeBack(item, updates) {
  // Closing the loop is what makes re-running a sync a no-op. Keep raw current: several updates
  // can land on one item in a run, and writing from a stale copy would undo the earlier ones.
  item.raw = updateFrontmatter(item.raw, updates);
  const { fm } = splitFrontmatter(item.raw);
  item.fm = fm;
  fs.writeFileSync(item.path, item.raw, 'utf8');
}

const syncFields = (entry, url, number, labels) => ({
  github: url, github_number: number, synced_hash: entry.fileHash,
  synced_labels: [...labels].sort(), synced_at: new Date().toISOString(),
});

function applyOne(entry, repo, opts) {
  const { item, body } = entry;
  const useLabels = usableLabels(item, opts);
  const skipped = entry.labels.filter((l) => !useLabels.includes(l));
  const repoArgs = repo ? ['--repo', repo] : [];

  if (entry.state === 'create') {
    const url = withTempBody(body, (f) => {
      const args = ['issue', 'create', ...repoArgs, '--title', titleOf(item), '--body-file', f];
      for (const l of useLabels) args.push('--label', l);
      return gh(args).trim().split('\n').pop().trim();
    });
    const number = url.split('/').pop();
    writeBack(item, syncFields(entry, url, number, useLabels));
    return { url, number, skipped };
  }

  const number = String(entry.issue.number);
  withTempBody(carryChecks(body, entry.issue.body), (f) => {
    const args = ['issue', 'edit', number, ...repoArgs, '--title', titleOf(item), '--body-file', f];
    for (const l of useLabels) args.push('--add-label', l);
    for (const l of staleLabels(item, entry.issue)) args.push('--remove-label', l);
    gh(args);
  });
  writeBack(item, syncFields(entry, entry.issue.url, number, useLabels));
  return { url: entry.issue.url, number, skipped };
}

// --accept-issue: the issue body becomes the file's body. If that leaves the issue different from
// a fresh projection (its marker was removed, say), the issue is repaired too.
function adoptFromIssue(entry, repo, opts) {
  const { item, issue } = entry;
  item.body = extractBody(issue.body || '', !!item.fm.parent);
  item.raw = replaceBody(item.raw, item.body);
  fs.writeFileSync(item.path, item.raw, 'utf8');
  entry.body = projectBody(item, entry.parentNumber);
  entry.fileHash = hashOf(entry.body);
  if (entry.fileHash !== entry.issueHash) return applyOne(entry, repo, opts);
  writeBack(item, syncFields(entry, issue.url, String(issue.number), usableLabels(item, opts)));
  return { url: issue.url, number: String(issue.number), skipped: [] };
}

// ---- report ----------------------------------------------------------------
const ICON = { create: '+', 'local-edit': '^', 'remote-edit': '!', conflict: 'X', 'in-sync': '=', adopt: '~', missing: '?', ambiguous: '?', invalid: 'E', unverified: '?' };

function report(plan, orphans, args) {
  const counts = {};
  for (const e of plan) counts[e.state] = (counts[e.state] || 0) + 1;

  const lines = ['', `Backlog sync plan — ${args.repo || 'current repo'} (${args.apply ? 'APPLY' : 'PLAN, read-only'})`, ''];
  for (const e of plan) {
    const n = e.issue ? `#${e.issue.number}` : '—';
    lines.push(`  ${ICON[e.state] || '?'} ${e.state.padEnd(11)} ${e.item.fm.id.padEnd(10)} ${n.padEnd(6)} ${e.item.fm.title || ''}`);
    if (e.reason) lines.push(`      ${e.reason}`);
    if (e.state === 'conflict' && !e.reason) lines.push(`      both sides changed since ${e.ancestor} — pick one with --accept-file or --accept-issue`);
    if (e.state === 'remote-edit') lines.push('      issue body edited in GitHub — review, then --accept-issue to keep it or --accept-file to replace it');
    if (e.closedDrift) lines.push(`      issue is CLOSED but file state is "${e.item.fm.state}" — --apply sets it to done`);
    if (e.openDrift) lines.push('      file says done but the issue is OPEN — GitHub owns state: close the issue or correct the file');
    if (e.issue && e.pairedBy === 'marker' && e.state !== 'in-sync') {
      lines.push(`      paired only by the body marker, on an issue by @${(e.issue.author && e.issue.author.login) || 'unknown'} — check it's really this item`);
    }
  }
  for (const o of orphans) lines.push(`  ? orphan      ${o.id.padEnd(10)} #${String(o.number).padEnd(5)} ${o.title} — no file; left untouched, decide what to do with it`);
  lines.push('');
  lines.push('  ' + Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', '));
  lines.push('');
  return lines.join('\n');
}

// ---- main ------------------------------------------------------------------
function checkAcceptFlags(args, plan) {
  const accepted = [...args.acceptFile, ...args.acceptIssue];
  if (!accepted.length) return;
  if (!args.apply) throw new Error('--accept-file and --accept-issue need --apply');
  for (const id of accepted) {
    if (args.acceptFile.includes(id) && args.acceptIssue.includes(id)) throw new Error(`${id}: pick --accept-file or --accept-issue, not both`);
    const e = plan.find((p) => p.item.fm.id === id);
    if (!e) throw new Error(`${id}: no such backlog item`);
    if (!ACCEPTABLE.has(e.state)) throw new Error(`${id}: is ${e.state}, nothing to accept`);
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { process.stdout.write(USAGE); return 0; }

  const dir = path.resolve(args.dir);
  if (!fs.existsSync(dir)) { process.stderr.write(`backlog dir not found: ${args.dir}\n`); return 2; }

  const items = collectItems(dir);
  if (!items.length) { process.stderr.write(`no backlog items with frontmatter under ${args.dir}\n`); return 2; }

  const repoArgs = args.repo ? ['--repo', args.repo] : [];
  const issues = ghJSON(['issue', 'list', ...repoArgs, '--state', 'all', '--limit', String(args.limit), '--json', ISSUE_FIELDS]) || [];
  const truncated = issues.length >= args.limit;
  const listed = new Set(issues.map((i) => String(i.number)));
  for (const it of items) {
    const n = it.fm.github_number ? String(it.fm.github_number) : '';
    if (n && !listed.has(n)) {
      listed.add(n);
      const issue = viewIssue(n, repoArgs);
      if (issue) issues.push(issue);
    }
  }
  const knownLabels = new Set((ghJSON(['label', 'list', ...repoArgs, '--limit', '1000', '--json', 'name']) || []).map((l) => l.name));
  const opts = { knownLabels, createLabels: args.createLabels, truncated, invalid: validate(items) };

  const plan = classify(items, issues, opts);
  const orphans = findOrphans(items, issues);
  checkAcceptFlags(args, plan);

  if (args.json) {
    process.stdout.write(JSON.stringify({
      repo: args.repo || null, applied: args.apply, truncated, orphans,
      items: plan.map((e) => ({
        id: e.item.fm.id, type: e.item.fm.type, file: e.item.relPath, state: e.state, reason: e.reason,
        issue: e.issue ? e.issue.number : null, fileHash: e.fileHash, issueHash: e.issueHash,
        ancestor: e.ancestor, closedDrift: e.closedDrift, openDrift: e.openDrift, pairedBy: e.issue ? e.pairedBy : null,
      })),
    }, null, 2) + '\n');
  } else {
    process.stdout.write(report(plan, orphans, args));
  }

  const inScope = (e) => !args.only.length || args.only.includes(e.item.fm.id)
    || args.acceptFile.includes(e.item.fm.id) || args.acceptIssue.includes(e.item.fm.id);
  const unresolved = (list) => list.filter((e) => inScope(e) && BLOCKED.has(e.state)).length;
  if (!args.apply) return unresolved(plan) ? 1 : 0;

  if (args.createLabels) {
    const missing = new Set(plan.filter((e) => inScope(e) && !BLOCKED.has(e.state))
      .flatMap((e) => e.labels).filter((l) => !knownLabels.has(l)));
    for (const l of missing) {
      gh(['label', 'create', l, ...repoArgs]);
      knownLabels.add(l);
      process.stdout.write(`  created label ${l}\n`);
    }
  }

  const numberById = new Map();
  for (const e of plan) if (e.issue) numberById.set(e.item.fm.id, String(e.issue.number));
  let written = 0;
  for (const e of plan) {
    const { id } = e.item.fm;
    // A parent created earlier in this run gives its children a real link now, not a run later.
    const parentNow = e.item.fm.parent ? numberById.get(e.item.fm.parent) || null : null;
    if (parentNow !== e.parentNumber) {
      e.parentNumber = parentNow;
      e.body = projectBody(e.item, parentNow);
      e.fileHash = hashOf(e.body);
      if (e.state === 'in-sync' || e.state === 'adopt') e.state = 'local-edit';
    }
    if (!inScope(e)) continue;

    if (args.acceptIssue.includes(id)) {
      const res = adoptFromIssue(e, args.repo, opts);
      e.state = 'in-sync';
      process.stdout.write(`  adopted ${id} from ${res.url}\n`);
      continue;
    }
    if (args.acceptFile.includes(id)) {
      const res = applyOne({ ...e, state: 'local-edit' }, args.repo, opts);
      e.state = 'in-sync';
      written++;
      process.stdout.write(`  overwrote ${id} -> ${res.url}\n`);
      continue;
    }
    if (BLOCKED.has(e.state)) continue;

    if (e.closedDrift) writeBack(e.item, { state: 'done' });             // GitHub -> file
    if (e.state === 'in-sync' || e.state === 'adopt') {
      if (e.refresh) writeBack(e.item, syncFields(e, e.issue.url, String(e.issue.number), usableLabels(e.item, opts)));
      continue;
    }
    const res = applyOne(e, args.repo, opts);
    numberById.set(id, String(res.number));
    written++;
    process.stdout.write(`  ${e.state === 'create' ? 'created' : 'updated'} ${id} -> ${res.url}\n`);
    if (res.skipped.length) process.stdout.write(`      skipped missing labels: ${res.skipped.join(', ')} (use --create-labels)\n`);
  }
  const left = unresolved(plan);
  process.stdout.write(`\n  ${written} issue(s) written, ${left} left for a human\n`);
  return left ? 1 : 0;
}

if (require.main === module) {
  try {
    process.exit(main());
  } catch (err) {
    process.stderr.write(`backlog-sync failed: ${err.message}\n`);
    process.exit(2);
  }
}

module.exports = { splitFrontmatter, updateFrontmatter, replaceBody, projectBody, extractBody, carryChecks, hashOf, classify, validate, findOrphans, labelsFor, staleLabels, collectItems, parseArgs, MARKER, BLOCKED };
