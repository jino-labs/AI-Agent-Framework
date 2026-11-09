#!/usr/bin/env node
// Tests for the sync engine's pure logic: frontmatter parsing/updating, deterministic body
// projection, and the three-way drift classification. No network, no gh, no fixtures on disk.
//   node plugins/scrum-agent/scripts/backlog-sync.test.js
'use strict';
const assert = require('assert');
const { splitFrontmatter, updateFrontmatter, projectBody, extractBody, carryChecks, hashOf, classify, validate, labelsFor, MARKER } =
  require('./backlog-sync.js');
const normalize = (s) => s.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (err) { console.error(`  FAIL ${name}\n       ${err.message}`); process.exitCode = 1; }
};

const FILE = `---
id: US-021
type: user-story
title: Save a delivery address at checkout
parent: FEAT-004
state: ready
points: 3
labels: [checkout, frontend]
---

As a returning shopper, I want to save my address so that I check out faster.
`;

const item = (overrides = {}) => {
  const { fm, body } = splitFrontmatter(FILE);
  return { path: '/tmp/US-021.md', relPath: 'docs/backlog/stories/US-021.md', raw: FILE,
    fm: { ...fm, ...overrides }, body };
};

console.log('\nbacklog-sync engine\n');

test('parses scalar, list and numeric frontmatter', () => {
  const { fm } = splitFrontmatter(FILE);
  assert.strictEqual(fm.id, 'US-021');
  assert.strictEqual(fm.title, 'Save a delivery address at checkout');
  assert.deepStrictEqual(fm.labels, ['checkout', 'frontend']);
  assert.strictEqual(fm.points, '3');
});

test('ignores frontmatter comments and strips trailing ones', () => {
  const raw = '---\nid: US-1\ntype: user-story\n# a comment line\nstate: new   # trailing\n---\n\nbody\n';
  const { fm } = splitFrontmatter(raw);
  assert.strictEqual(fm.state, 'new');
  assert.ok(!('# a comment line' in fm));
});

test('a file with no frontmatter yields no item', () => {
  const { fm, body } = splitFrontmatter('# just markdown\n');
  assert.strictEqual(fm, null);
  assert.strictEqual(body, '# just markdown\n');
});

test('updateFrontmatter replaces existing keys and appends new ones', () => {
  const out = updateFrontmatter(FILE, { state: 'in-sprint', github_number: '187' });
  const { fm, body } = splitFrontmatter(out);
  assert.strictEqual(fm.state, 'in-sprint');
  assert.strictEqual(fm.github_number, '187');
  assert.strictEqual(fm.id, 'US-021', 'untouched keys survive');
  assert.ok(body.includes('returning shopper'), 'body is preserved verbatim');
});

test('projection is deterministic and carries the identity marker', () => {
  const a = projectBody(item(), null);
  const b = projectBody(item(), null);
  assert.strictEqual(a, b);
  assert.ok(a.trimEnd().endsWith(MARKER('US-021')), 'marker is the last line');
  assert.strictEqual(hashOf(a), hashOf(b));
});

test('projection changes once the parent issue number is known', () => {
  const withoutParent = projectBody(item(), null);
  const withParent = projectBody(item(), '42');
  assert.notStrictEqual(hashOf(withoutParent), hashOf(withParent));
  assert.ok(withParent.includes('Parent: #42'));
});

test('hashing ignores CRLF and trailing whitespace', () => {
  assert.strictEqual(hashOf('a\nb'), hashOf('a\r\nb   \n'));
});

test('hashing ignores ticks but not the checkbox text', () => {
  assert.strictEqual(hashOf('- [ ] a'), hashOf('- [x] a'));
  assert.strictEqual(hashOf('- [ ] a'), hashOf('- [X] a'));
  assert.notStrictEqual(hashOf('- [ ] a'), hashOf('- [ ] b'));
});

test('a frontmatter comment is not a value, but a hash in a value is', () => {
  const fm = (t) => splitFrontmatter(`---\n${t}\n---\nbody`).fm;
  assert.strictEqual(fm('points:      # sized like a story').points, '');
  assert.strictEqual(fm('parent: FEAT-1   # the feature').parent, 'FEAT-1');
  assert.strictEqual(fm('title: Fix crash on order #123').title, 'Fix crash on order #123');
  assert.strictEqual(fm('title: "Fix order #123"').title, 'Fix order #123');
  assert.strictEqual(fm("title: 'a: b' # note").title, 'a: b');
});

test('labels parse as inline and block lists', () => {
  const fm = (t) => splitFrontmatter(`---\n${t}\n---\nbody`).fm;
  assert.deepStrictEqual(fm('labels: [a, "b"]').labels, ['a', 'b']);
  assert.deepStrictEqual(fm('labels:\n  - a\n  - b\nstate: new').labels, ['a', 'b']);
  assert.strictEqual(fm('labels:\n  - a\n  - b\nstate: new').state, 'new');
  assert.deepStrictEqual(fm('labels: []').labels, []);
});

test('extractBody inverts projectBody', () => {
  assert.strictEqual(extractBody(projectBody(item(), '42'), true), normalize(item().body));
  assert.strictEqual(extractBody('Parent: x\n\nhand-written', true), 'hand-written');
  assert.strictEqual(extractBody('no wrapper at all', false), 'no wrapper at all');
});

test('carryChecks keeps remote ticks only on matching lines', () => {
  const out = carryChecks('- [ ] a\n- [ ] new\ntext', '- [x] a\n- [x] removed\n');
  assert.strictEqual(out, '- [x] a\n- [ ] new\ntext');
});

test('updateFrontmatter writes lists, and values with a dollar sign intact', () => {
  const out = updateFrontmatter(FILE, { synced_labels: ['a', 'b'], github: 'x$&y' });
  const { fm } = splitFrontmatter(out);
  assert.deepStrictEqual(fm.synced_labels, ['a', 'b']);
  assert.strictEqual(fm.github, 'x$&y');
});

test('validate flags duplicate ids and missing parents', () => {
  const a = { path: 'a', fm: { id: 'US-1' } };
  const b = { path: 'b', fm: { id: 'US-1' } };
  const c = { path: 'c', fm: { id: 'US-2', parent: 'FEAT-9' } };
  const d = { path: 'd', fm: { id: 'FEAT-1' } };
  const e = { path: 'e', fm: { id: 'US-3', parent: 'FEAT-1' } };
  const invalid = validate([a, b, c, d, e]);
  assert.deepStrictEqual([...invalid.keys()].sort(), ['a', 'b', 'c']);
});

test('labels combine type, custom labels and points', () => {
  assert.deepStrictEqual(labelsFor(item()).sort(), ['checkout', 'frontend', 'points/3', 'user-story']);
});

// --- the three-way drift check ---------------------------------------------
const issueFor = (body, extra = {}) => ({ number: 187, title: 'Save a delivery address at checkout', body, state: 'OPEN',
  url: 'https://github.com/o/r/issues/187', labels: labelsFor(item()).map((name) => ({ name })), ...extra });

const stateOf = (fmOverrides, issueBody, issueExtra) => {
  const it = item({ github_number: '187', ...fmOverrides });
  const issues = issueBody === null ? [] : [issueFor(issueBody, issueExtra)];
  return classify([it], issues)[0];
};

const projected = projectBody(item(), null);
const ancestor = hashOf(projected);

test('no issue anywhere -> create', () => {
  assert.strictEqual(stateOf({ github_number: '' }, null).state, 'create');
});

test('paired, never hashed, identical -> adopt', () => {
  assert.strictEqual(stateOf({}, projected).state, 'adopt');
});

test('paired, never hashed, different -> conflict, never overwritten', () => {
  assert.strictEqual(stateOf({}, projected + '\nedited in github').state, 'conflict');
});

test('title drift -> local-edit even with identical bodies', () => {
  assert.strictEqual(stateOf({ synced_hash: ancestor }, projected, { title: 'Renamed' }).state, 'local-edit');
});

test('both sides match the ancestor -> in-sync', () => {
  assert.strictEqual(stateOf({ synced_hash: ancestor }, projected).state, 'in-sync');
});

test('file moved, issue still at ancestor -> local-edit', () => {
  // The issue still holds the previously synced body; only the file has moved on.
  const staleBody = projected.replace('check out faster', 'check out much faster');
  const entry = stateOf({ synced_hash: hashOf(staleBody) }, staleBody);
  assert.strictEqual(entry.state, 'local-edit');
});

test('file at ancestor, issue moved -> remote-edit', () => {
  assert.strictEqual(stateOf({ synced_hash: ancestor }, projected + '\nedited in github').state, 'remote-edit');
});

test('both moved -> conflict, never auto-resolved', () => {
  assert.strictEqual(stateOf({ synced_hash: 'deadbeef' }, projected + '\nedited in github').state, 'conflict');
});

test('both moved to identical content -> in-sync, not a false conflict', () => {
  // Ancestor is stale on both sides, but they agree — converging independently is not a clash.
  assert.strictEqual(stateOf({ synced_hash: 'deadbeef' }, projected).state, 'in-sync');
});

test('re-pairs by body marker when frontmatter lost the issue number', () => {
  const entry = stateOf({ github_number: '', synced_hash: ancestor }, projected);
  assert.strictEqual(entry.state, 'in-sync', 'found via the marker instead of creating a duplicate');
  assert.strictEqual(entry.issue.number, 187);
});

test('closed issue against a non-done file is flagged: GitHub owns state', () => {
  const entry = stateOf({ synced_hash: ancestor }, projected, { state: 'CLOSED' });
  assert.strictEqual(entry.closedDrift, true);
});

test('closed issue against a done file is not drift', () => {
  const entry = stateOf({ synced_hash: ancestor, state: 'done' }, projected, { state: 'CLOSED' });
  assert.strictEqual(entry.closedDrift, false);
});

console.log(`\n${passed} passed${process.exitCode ? ', with failures' : ''}\n`);
