#!/usr/bin/env node
// Asserts what the two UserPromptSubmit hooks inject, with and without a backlog in the project.
//   node plugins/scrum-agent/tests/hooks.test.js
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const HOOKS = path.join(__dirname, '..', 'hooks');
const PRELOAD = path.join(__dirname, 'fake-gh.js');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-hooks-'));
const plain = path.join(base, 'plain');
const withBacklog = path.join(base, 'backlog');
fs.mkdirSync(plain);
fs.mkdirSync(path.join(withBacklog, '.git'), { recursive: true });
fs.mkdirSync(path.join(withBacklog, 'docs/backlog/stories'), { recursive: true });
const story = path.join(withBacklog, 'docs/backlog/stories/US-001.md');
fs.writeFileSync(story, '---\nid: US-001\ntype: user-story\ntitle: Save address\nstate: ready\nlabels: []\n---\n\nAs a shopper.\n');
const db = path.join(base, 'gh.json');
fs.writeFileSync(db, JSON.stringify({ next: 1, issues: [], labels: ['user-story'], calls: [] }));

function hook(name, prompt, dir, env = {}) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, name)], {
    input: JSON.stringify({ prompt, cwd: dir }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, ...env },
  });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
}
const snippets = (prompt, dir) => [...hook('inject-context.js', prompt, dir).matchAll(/^# (.+?) reminder/gm)].map((m) => m[1]).join(' + ');
// Forward slashes: NODE_OPTIONS treats a backslash inside quotes as an escape.
const FAKE = { NODE_OPTIONS: `--require "${PRELOAD.replace(/\\/g, '/')}"`, FAKE_GH: db };

const cases = [
  // Silent in a project with no backlog, whatever the wording
  ['commit this and push', plain, ''],
  ['split this string on commas', plain, ''],
  ['add a feature flag', plain, ''],
  ['fix the parent component props', plain, ''],
  ['sync the fork', plain, ''],
  // ...unless the prompt is unmistakably about a backlog
  ['write a user story for checkout', plain, 'User story format'],
  ['escribe una historia de usuario', plain, 'User story format'],
  // In a project with a backlog, in both languages
  ['add a story', withBacklog, 'User story format'],
  ['criterios de aceptación para el login', withBacklog, 'Acceptance criteria'],
  ['dame una estimación', withBacklog, 'Estimation'],
  ['esta historia es demasiado grande, hay que dividirla', withBacklog, 'User story format + Story splitting'],
  ['sincroniza con GitHub', withBacklog, 'Backlog ↔ GitHub sync'],
  ['cierra el sprint', withBacklog, 'Sprint planning'],
  // Everyday wording doesn't trigger, even there
  ['commit this and push', withBacklog, ''],
  ['split this string on commas', withBacklog, ''],
];

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (err) { console.error(`  FAIL ${name}\n       ${err.message}`); process.exitCode = 1; }
};

console.log('\nscrum-agent hooks\n');
for (const [prompt, dir, expected] of cases) {
  test(`"${prompt}" [${path.basename(dir)}]`, () => assert.strictEqual(snippets(prompt, dir), expected));
}

test('presync stays silent without a backlog', () => {
  assert.strictEqual(hook('presync.js', 'plan the sprint', plain, FAKE), '');
});
test('presync stays silent on an unrelated prompt', () => {
  assert.strictEqual(hook('presync.js', 'rename this variable', withBacklog, FAKE), '');
});
test('presync reports the plan, for prompts in either language', () => {
  assert.ok(hook('presync.js', 'plan the sprint', withBacklog, FAKE).includes('| create | 1 |'));
  assert.ok(hook('presync.js', 'revisa las historias de usuario', withBacklog, FAKE).includes('| create | 1 |'));
});
test('presync does not serve a cached plan once a backlog file changes', () => {
  hook('presync.js', 'plan the sprint', withBacklog, FAKE);
  fs.writeFileSync(story, fs.readFileSync(story, 'utf8').replace('id: US-001', 'id: US-001\nparent: FEAT-404'));
  const out = hook('presync.js', 'plan the sprint', withBacklog, FAKE);
  assert.ok(out.includes('invalid') && out.includes('FEAT-404'), out);
});

const key = require('crypto').createHash('sha256').update(withBacklog).digest('hex').slice(0, 12);
fs.rmSync(path.join(os.tmpdir(), `scrum-agent-presync-${key}.json`), { force: true });
fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${passed} passed${process.exitCode ? ', with failures' : ''}\n`);
