#!/usr/bin/env node
// Runs the real engine, including --apply, against an in-memory GitHub (tests/fake-gh.js).
//   node plugins/scrum-agent/tests/sync-e2e.test.js
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ENGINE = path.join(__dirname, '..', 'scripts', 'backlog-sync.js');
const PRELOAD = path.join(__dirname, 'fake-gh.js');
const LABELS = ['epic', 'feature', 'user-story', 'bug', 'spike', 'points/3', 'points/5', 'frontend'];
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-e2e-'));
let n = 0;

function world() {
  const dir = path.join(base, String(n++));
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  const db = path.join(dir, 'gh.json');
  fs.writeFileSync(db, JSON.stringify({ next: 1, issues: [], labels: LABELS, calls: [] }));
  const at = (rel) => path.join(dir, 'docs/backlog', rel);
  const w = {
    dir,
    file(rel, text) { fs.mkdirSync(path.dirname(at(rel)), { recursive: true }); fs.writeFileSync(at(rel), text); },
    read: (rel) => fs.readFileSync(at(rel), 'utf8'),
    edit(rel, fn) { fs.writeFileSync(at(rel), fn(fs.readFileSync(at(rel), 'utf8'))); },
    remove: (rel) => fs.rmSync(at(rel)),
    gh: () => JSON.parse(fs.readFileSync(db, 'utf8')),
    setGh(fn) { const d = w.gh(); fn(d); fs.writeFileSync(db, JSON.stringify(d)); },
    issue: (id) => w.gh().issues.find((i) => i.body.includes(`scrum-agent:id=${id} `)),
    run(args = [], cwd = dir) {
      const r = spawnSync(process.execPath, ['-r', PRELOAD, ENGINE, '--dir', path.join(dir, 'docs/backlog'), ...args],
        { cwd, encoding: 'utf8', env: { ...process.env, FAKE_GH: db } });
      return { code: r.status, out: r.stdout, err: r.stderr };
    },
    plan(cwd) {
      const r = w.run(['--json'], cwd);
      assert.notStrictEqual(r.code, 2, r.err);
      return JSON.parse(r.out);
    },
    state(id, cwd) { return w.plan(cwd).items.find((i) => i.id === id).state; },
    apply(...args) { const r = w.run(['--apply', ...args]); assert.notStrictEqual(r.code, 2, r.err); return r; },
    writes: () => w.gh().calls.length,
  };
  return w;
}

const EPIC = '---\nid: EPIC-001\ntype: epic\ntitle: Cut abandonment\nstate: new\nlabels: []\n---\n\nOutcome.\n';
const FEAT = '---\nid: FEAT-001\ntype: feature\ntitle: Guest checkout\nparent: EPIC-001\nstate: new\nlabels: []\n---\n\nCapability.\n';
const STORY = '---\nid: US-001\ntype: user-story\ntitle: Save address\nparent: FEAT-001\nstate: ready\npoints: 3\nlabels: [frontend]\n---\n\nAs a shopper.\n\n- [ ] p95 under 300 ms\n- [ ] Keyboard navigable\n';
const seeded = () => {
  const w = world();
  w.file('epics/EPIC-001.md', EPIC);
  w.file('features/FEAT-001.md', FEAT);
  w.file('stories/US-001.md', STORY);
  return w;
};
const synced = () => { const w = seeded(); w.apply(); return w; };
const fmValue = (text, key) => (text.match(new RegExp(`^${key}: (.*)$`, 'm')) || [])[1];

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (err) { console.error(`  FAIL ${name}\n       ${err.message}`); process.exitCode = 1; }
};

console.log('\nbacklog-sync end to end\n');

// --- Idempotency --------------------------------------------------------------------------
test('first apply links children to their parents in one pass', () => {
  const w = synced();
  assert.ok(w.issue('FEAT-001').body.startsWith('Parent: #1 (EPIC-001)'));
  assert.ok(w.issue('US-001').body.startsWith('Parent: #2 (FEAT-001)'));
});
test('re-running after a sync writes nothing and changes no file', () => {
  const w = synced();
  const before = [w.writes(), w.read('stories/US-001.md')];
  const r = w.apply();
  assert.strictEqual(r.code, 0);
  assert.deepStrictEqual([w.writes(), w.read('stories/US-001.md')], before);
  assert.ok(w.plan().items.every((i) => i.state === 'in-sync'));
});
test('the working directory does not affect the result', () => {
  const w = synced();
  assert.strictEqual(w.state('US-001', path.join(w.dir, 'docs')), 'in-sync');
});
test('a parent created later links its existing child in the same run', () => {
  const w = world();
  w.file('epics/EPIC-001.md', EPIC);
  w.file('features/FEAT-001.md', FEAT);
  w.apply();
  w.file('stories/US-001.md', STORY.replace('parent: FEAT-001', 'parent: FEAT-002'));
  w.file('features/FEAT-002.md', FEAT.replace(/FEAT-001/, 'FEAT-002'));
  w.apply();
  assert.ok(w.issue('US-001').body.startsWith(`Parent: #${w.issue('FEAT-002').number} `));
  assert.ok(w.plan().items.every((i) => i.state === 'in-sync'));
});

// --- File-owned fields --------------------------------------------------------------------
test('a title edit reaches GitHub', () => {
  const w = synced();
  w.edit('stories/US-001.md', (s) => s.replace('title: Save address', 'title: Save a delivery address'));
  assert.strictEqual(w.state('US-001'), 'local-edit');
  w.apply();
  assert.strictEqual(w.issue('US-001').title, 'Save a delivery address');
  assert.strictEqual(w.state('US-001'), 'in-sync');
});
test('a points change replaces the label instead of accumulating', () => {
  const w = synced();
  w.edit('stories/US-001.md', (s) => s.replace('points: 3', 'points: 5'));
  assert.strictEqual(w.state('US-001'), 'local-edit');
  w.apply();
  const { labels } = w.issue('US-001');
  assert.ok(labels.includes('points/5') && !labels.includes('points/3'), labels.join());
  assert.strictEqual(w.state('US-001'), 'in-sync');
});
test('a label removed from the file leaves the issue; labels it never set stay', () => {
  const w = synced();
  w.setGh((d) => { d.labels.push('team-label'); d.issues.find((i) => i.body.includes('US-001')).labels.push('team-label'); });
  w.edit('stories/US-001.md', (s) => s.replace('labels: [frontend]', 'labels: []'));
  w.apply();
  const { labels } = w.issue('US-001');
  assert.ok(!labels.includes('frontend') && labels.includes('team-label'), labels.join());
});
test('a missing label is skipped, and that does not read as drift forever', () => {
  const w = seeded();
  w.edit('stories/US-001.md', (s) => s.replace('labels: [frontend]', 'labels: [nope]'));
  const r = w.apply();
  assert.ok(r.out.includes('skipped missing labels: nope'));
  assert.strictEqual(w.state('US-001'), 'in-sync');
});
test('--create-labels creates the label and uses it', () => {
  const w = seeded();
  w.edit('stories/US-001.md', (s) => s.replace('labels: [frontend]', 'labels: [brand-new]'));
  w.apply('--create-labels');
  assert.ok(w.gh().labels.includes('brand-new'));
  assert.ok(w.issue('US-001').labels.includes('brand-new'));
});
test('state is not projected: changing it writes nothing to GitHub', () => {
  const w = synced();
  const before = w.writes();
  w.edit('stories/US-001.md', (s) => s.replace('state: ready', 'state: in-sprint'));
  w.apply();
  assert.strictEqual(w.writes(), before);
});

// --- Checkboxes ---------------------------------------------------------------------------
const tick = (w) => w.setGh((d) => {
  const i = d.issues.find((x) => x.body.includes('scrum-agent:id=US-001 '));
  i.body = i.body.replace('- [ ] p95', '- [x] p95');
});
test('ticking a box in GitHub is not an edit', () => {
  const w = synced();
  tick(w);
  const r = w.run(['--json']);
  assert.strictEqual(r.code, 0);
  assert.strictEqual(JSON.parse(r.out).items.find((i) => i.id === 'US-001').state, 'in-sync');
});
test('pushing a file edit keeps the boxes ticked in GitHub', () => {
  const w = synced();
  tick(w);
  w.edit('stories/US-001.md', (s) => s.replace('As a shopper.', 'As a returning shopper.'));
  w.apply();
  const { body } = w.issue('US-001');
  assert.ok(body.includes('returning shopper') && body.includes('- [x] p95') && body.includes('- [ ] Keyboard'));
  assert.ok(w.read('stories/US-001.md').includes('- [ ] p95'), 'the file keeps the spec, not the tick');
  assert.strictEqual(w.state('US-001'), 'in-sync');
});

// --- Resolving what a human must decide ---------------------------------------------------
const remoteEdit = (w) => w.setGh((d) => {
  const i = d.issues.find((x) => x.body.includes('scrum-agent:id=US-001 '));
  i.body = i.body.replace('As a shopper.', 'As a shopper, edited in GitHub.');
});
test('a remote edit blocks, survives a plain apply, and exits 1', () => {
  const w = synced();
  remoteEdit(w);
  assert.strictEqual(w.state('US-001'), 'remote-edit');
  assert.strictEqual(w.apply().code, 1);
  assert.ok(w.issue('US-001').body.includes('edited in GitHub'));
});
test('--accept-issue copies the edit into the file, without the projection wrapper', () => {
  const w = synced();
  remoteEdit(w);
  assert.strictEqual(w.apply('--accept-issue', 'US-001').code, 0);
  const file = w.read('stories/US-001.md');
  assert.ok(file.includes('edited in GitHub'));
  assert.ok(!file.includes('Synced from') && !file.includes('scrum-agent:id') && !file.includes('Parent:'));
  assert.strictEqual(w.state('US-001'), 'in-sync');
});
test('after accepting, the next ordinary edit is a plain local edit', () => {
  const w = synced();
  remoteEdit(w);
  w.apply('--accept-issue', 'US-001');
  w.edit('stories/US-001.md', (s) => s.replace('edited in GitHub', 'edited again'));
  assert.strictEqual(w.state('US-001'), 'local-edit');
  w.apply();
  assert.ok(w.issue('US-001').body.includes('edited again'));
});
test('--accept-file replaces the remote edit', () => {
  const w = synced();
  remoteEdit(w);
  assert.strictEqual(w.apply('--accept-file', 'US-001').code, 0);
  assert.ok(!w.issue('US-001').body.includes('edited in GitHub'));
  assert.strictEqual(w.state('US-001'), 'in-sync');
});
test('a conflict resolves either way', () => {
  for (const flag of ['--accept-file', '--accept-issue']) {
    const w = synced();
    remoteEdit(w);
    w.edit('stories/US-001.md', (s) => s.replace('As a shopper.', 'As a shopper, edited in the file.'));
    assert.strictEqual(w.state('US-001'), 'conflict');
    assert.strictEqual(w.apply(flag, 'US-001').code, 0);
    assert.strictEqual(w.state('US-001'), 'in-sync');
    const winner = flag === '--accept-file' ? 'edited in the file' : 'edited in GitHub';
    assert.ok(w.read('stories/US-001.md').includes(winner) && w.issue('US-001').body.includes(winner));
  }
});
test('editing the file to match the issue by hand converges, and refreshes the hash', () => {
  const w = synced();
  remoteEdit(w);
  w.edit('stories/US-001.md', (s) => s.replace('As a shopper.', 'As a shopper, edited in GitHub.'));
  assert.strictEqual(w.state('US-001'), 'in-sync');
  w.apply();
  w.edit('stories/US-001.md', (s) => s.replace('edited in GitHub', 'edited again'));
  assert.strictEqual(w.state('US-001'), 'local-edit');
});
test('accept flags refuse bad input', () => {
  const w = synced();
  assert.strictEqual(w.run(['--accept-file', 'US-001']).code, 2, 'needs --apply');
  assert.strictEqual(w.run(['--apply', '--accept-file', 'US-001']).code, 2, 'nothing to accept');
  assert.strictEqual(w.run(['--apply', '--accept-file', 'US-999']).code, 2, 'unknown id');
  remoteEdit(w);
  assert.strictEqual(w.run(['--apply', '--accept-file', 'US-001', '--accept-issue', 'US-001']).code, 2, 'both sides');
  assert.strictEqual(w.run(['--bogus']).code, 2, 'unknown flag');
});
test('--only writes just the named items', () => {
  const w = seeded();
  w.apply('--only', 'EPIC-001');
  assert.strictEqual(w.gh().issues.length, 1);
});

// --- Never overwrite or duplicate silently ------------------------------------------------
test('a lost hash with an edited issue blocks instead of overwriting', () => {
  const w = synced();
  remoteEdit(w);
  w.edit('stories/US-001.md', (s) => s.replace(/synced_hash:.*\n/, ''));
  assert.strictEqual(w.state('US-001'), 'conflict');
  w.apply();
  assert.ok(w.issue('US-001').body.includes('edited in GitHub'));
});
test('lost frontmatter with an unchanged issue re-pairs with no write', () => {
  const w = synced();
  const before = w.writes();
  w.edit('stories/US-001.md', (s) => s.replace(/^(github|github_number|synced_hash|synced_at|synced_labels):.*\n/gm, ''));
  assert.strictEqual(w.state('US-001'), 'adopt');
  w.apply();
  assert.strictEqual(w.writes(), before);
  assert.strictEqual(fmValue(w.read('stories/US-001.md'), 'github_number'), String(w.issue('US-001').number));
});
test('a deleted issue blocks instead of being recreated', () => {
  const w = synced();
  w.setGh((d) => { d.issues = d.issues.filter((i) => !i.body.includes('US-001')); });
  assert.strictEqual(w.state('US-001'), 'missing');
  assert.strictEqual(w.apply().code, 1);
  assert.strictEqual(w.gh().issues.length, 2);
});
test('an issue older than the limit is still found', () => {
  const w = synced();
  w.setGh((d) => { for (let k = 0; k < 5; k++) d.issues.push({ number: d.next++, url: 'x', state: 'OPEN', title: 'noise', body: 'noise', labels: [] }); });
  w.apply('--limit', '3');
  assert.strictEqual(w.gh().issues.length, 8);
  assert.strictEqual(w.gh().issues.filter((i) => i.body.includes('scrum-agent:id=US-001 ')).length, 1);
});
test('reaching the limit blocks creates, because a duplicate can\'t be ruled out', () => {
  const w = synced();
  w.file('stories/US-002.md', STORY.replace('US-001', 'US-002'));
  w.setGh((d) => { for (let k = 0; k < 5; k++) d.issues.push({ number: d.next++, url: 'x', state: 'OPEN', title: 'noise', body: 'noise', labels: [] }); });
  const r = w.apply('--limit', '3');
  assert.strictEqual(r.code, 1);
  assert.ok(r.out.includes('unverified'));
  assert.strictEqual(w.gh().issues.length, 8);
});
test('a stranger\'s issue carrying the marker is not taken over', () => {
  const w = world();
  w.file('stories/US-001.md', STORY.replace('parent: FEAT-001\n', ''));
  w.setGh((d) => d.issues.push({ number: d.next++, url: 'u', state: 'OPEN', title: 'Stranger', body: 'Spam\n<!-- scrum-agent:id=US-001 -->', labels: [], author: { login: 'stranger' } }));
  const r = w.apply();
  assert.strictEqual(r.code, 1);
  assert.ok(r.out.includes('@stranger'), 'names who opened it');
  assert.strictEqual(w.gh().issues[0].title, 'Stranger');
  assert.ok(w.gh().issues[0].body.startsWith('Spam'));
});
test('a marker in the middle of a body does not pair', () => {
  const w = world();
  w.file('stories/US-001.md', STORY.replace('parent: FEAT-001\n', ''));
  w.setGh((d) => d.issues.push({ number: d.next++, url: 'u', state: 'OPEN', title: 'Quote', body: 'see <!-- scrum-agent:id=US-001 --> above', labels: [] }));
  assert.strictEqual(w.state('US-001'), 'create');
});
test('two issues claiming an id block', () => {
  const w = world();
  w.file('stories/US-001.md', STORY.replace('parent: FEAT-001\n', ''));
  w.setGh((d) => {
    for (let k = 0; k < 2; k++) d.issues.push({ number: d.next++, url: 'u', state: 'OPEN', title: 't', body: '<!-- scrum-agent:id=US-001 -->', labels: [] });
  });
  assert.strictEqual(w.state('US-001'), 'ambiguous');
});
test('github_number pointing at another item\'s issue blocks', () => {
  const w = synced();
  w.edit('stories/US-001.md', (s) => s.replace(/github_number: \d+/, 'github_number: 1'));
  assert.strictEqual(w.state('US-001'), 'invalid');
});
test('duplicate ids block both files and create nothing', () => {
  const w = world();
  w.file('stories/a.md', STORY.replace('parent: FEAT-001\n', ''));
  w.file('stories/b.md', STORY.replace('parent: FEAT-001\n', ''));
  assert.strictEqual(w.apply().code, 1);
  assert.strictEqual(w.gh().issues.length, 0);
});
test('a parent that does not exist blocks', () => {
  const w = world();
  w.file('stories/US-001.md', STORY);
  const r = w.apply();
  assert.strictEqual(r.code, 1);
  assert.ok(r.out.includes('parent FEAT-001 doesn\'t exist'));
});

// --- GitHub-owned state -------------------------------------------------------------------
const closeIssue = (w) => w.setGh((d) => { d.issues.find((i) => i.body.includes('scrum-agent:id=US-001 ')).state = 'CLOSED'; });
test('closing the issue sets the file to done', () => {
  const w = synced();
  closeIssue(w);
  w.apply();
  assert.strictEqual(fmValue(w.read('stories/US-001.md'), 'state'), 'done');
});
test('closing plus a file edit keeps done', () => {
  const w = synced();
  closeIssue(w);
  w.edit('stories/US-001.md', (s) => s.replace('As a shopper.', 'As a shopper, changed.'));
  w.apply();
  const file = w.read('stories/US-001.md');
  assert.strictEqual(fmValue(file, 'state'), 'done');
  assert.ok(w.issue('US-001').body.includes('changed'));
});
test('reopening an issue is reported, not silently ignored', () => {
  const w = synced();
  closeIssue(w);
  w.apply();
  w.setGh((d) => { d.issues.find((i) => i.body.includes('scrum-agent:id=US-001 ')).state = 'OPEN'; });
  assert.strictEqual(w.plan().items.find((i) => i.id === 'US-001').openDrift, true);
  assert.ok(w.run().out.includes('file says done but the issue is OPEN'));
});
test('a deleted file is reported as an orphan and the issue is left alone', () => {
  const w = synced();
  const before = w.writes();
  w.remove('stories/US-001.md');
  assert.strictEqual(w.plan().orphans[0].id, 'US-001');
  assert.ok(w.run().out.includes('orphan'));
  w.apply();
  assert.strictEqual(w.writes(), before);
  assert.strictEqual(w.issue('US-001').state, 'OPEN');
});
test('a github failure other than "not found" is an error, not a missing issue', () => {
  const w = synced();
  const r = spawnSync(process.execPath, ['-r', PRELOAD, ENGINE, '--dir', path.join(w.dir, 'docs/backlog')],
    { cwd: w.dir, encoding: 'utf8', env: { ...process.env, FAKE_GH: path.join(w.dir, 'does-not-exist.json') } });
  assert.strictEqual(r.status, 2);
});

fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${passed} passed${process.exitCode ? ', with failures' : ''}\n`);
