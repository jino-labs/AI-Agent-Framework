#!/usr/bin/env node
// Asserts the installer's settings handling and what the status line renders.
//   node plugins/statusline/tests/statusline.test.js
'use strict';
const assert = require('assert');
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPTS = path.join(__dirname, '..', 'scripts');
const { install, uninstall, commandFor } = require(path.join(SCRIPTS, 'install.js'));
const sl = require(path.join(SCRIPTS, 'statusline.js'));

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'statusline-test-'));
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const bgOf = (seg) => `\x1b[48;2;${seg.bg.join(';')}m`;
const quiet = () => {};
let n = 0;
function test(name, fn) {
  try { fn(); n++; console.log(`ok - ${name}`); }
  catch (e) { console.error(`FAIL - ${name}\n${e.stack}`); process.exitCode = 1; }
}
const freshDir = (name) => { const d = path.join(base, name); fs.mkdirSync(d, { recursive: true }); return d; };
const settingsOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
const backups = (dir) => fs.readdirSync(dir).filter((f) => f.startsWith('settings.json.bak-'));

// ── installer ───────────────────────────────────────────────────────
test('install into an empty config dir creates settings and copies the script', () => {
  const dir = freshDir('empty');
  assert.strictEqual(install({ configDir: dir }, quiet), 0);
  assert.deepStrictEqual(settingsOf(dir).statusLine, { type: 'command', command: commandFor(dir) });
  assert.ok(fs.existsSync(path.join(dir, 'statusline.js')));
  assert.strictEqual(backups(dir).length, 0);
});

test('install keeps every other setting and backs the old file up', () => {
  const dir = freshDir('keep');
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ model: 'opus', enabledPlugins: { a: true } }));
  assert.strictEqual(install({ configDir: dir }, quiet), 0);
  const s = settingsOf(dir);
  assert.strictEqual(s.model, 'opus');
  assert.deepStrictEqual(s.enabledPlugins, { a: true });
  assert.strictEqual(backups(dir).length, 1);
});

test('install refuses to replace a foreign status line without --force', () => {
  const dir = freshDir('foreign');
  const foreign = { type: 'command', command: 'pwsh -File other.ps1' };
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ statusLine: foreign }));
  assert.strictEqual(install({ configDir: dir }, quiet), 2);
  assert.deepStrictEqual(settingsOf(dir).statusLine, foreign);
  assert.ok(!fs.existsSync(path.join(dir, 'statusline.js')));
  assert.strictEqual(install({ configDir: dir, force: true }, quiet), 0);
  assert.strictEqual(settingsOf(dir).statusLine.command, commandFor(dir));
});

test('re-running install updates the script without rewriting settings', () => {
  const dir = freshDir('rerun');
  install({ configDir: dir }, quiet);
  const before = fs.readFileSync(path.join(dir, 'settings.json'), 'utf8');
  assert.strictEqual(install({ configDir: dir }, quiet), 0);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'), before);
  assert.strictEqual(backups(dir).length, 0);
});

test('install leaves invalid settings.json untouched', () => {
  const dir = freshDir('invalid');
  fs.writeFileSync(path.join(dir, 'settings.json'), '{ not json');
  assert.throws(() => install({ configDir: dir }, quiet), /not valid JSON/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'), '{ not json');
});

test('uninstall removes our entry and script but keeps other settings', () => {
  const dir = freshDir('uninstall');
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ model: 'opus' }));
  install({ configDir: dir }, quiet);
  assert.strictEqual(uninstall({ configDir: dir }, quiet), 0);
  const s = settingsOf(dir);
  assert.strictEqual(s.statusLine, undefined);
  assert.strictEqual(s.model, 'opus');
  assert.ok(!fs.existsSync(path.join(dir, 'statusline.js')));
});

test('uninstall leaves a foreign status line alone', () => {
  const dir = freshDir('uninstall-foreign');
  const foreign = { type: 'command', command: 'other' };
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ statusLine: foreign }));
  assert.strictEqual(uninstall({ configDir: dir }, quiet), 2);
  assert.deepStrictEqual(settingsOf(dir).statusLine, foreign);
});

test('the CLI exits 2 on a foreign status line', () => {
  const dir = freshDir('cli');
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'x' } }));
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'install.js'), '--config-dir', dir], { encoding: 'utf8' });
  assert.strictEqual(r.status, 2);
});

// ── pure helpers ────────────────────────────────────────────────────
test('bar draws 10 cells with partial blocks', () => {
  assert.strictEqual(sl.bar(0), '░'.repeat(10) + ' 0%');
  assert.strictEqual(sl.bar(100), '█'.repeat(10) + ' 100%');
  assert.strictEqual(strip(sl.bar(74)), '█'.repeat(7) + '▍' + '░'.repeat(2) + ' 74%');
  assert.strictEqual(sl.bar(150), sl.bar(100));
});

test('humanTokens', () => {
  assert.strictEqual(sl.humanTokens(200000), '200k');
  assert.strictEqual(sl.humanTokens(1000000), '1M');
  assert.strictEqual(sl.humanTokens(1500000), '1.5M');
});

test('until accepts epoch seconds, milliseconds and ISO, smallest unit minutes', () => {
  const now = Date.UTC(2026, 0, 1);
  assert.strictEqual(sl.until(now / 1000 + 8040, now), '2h14m');
  assert.strictEqual(sl.until(now + 45 * 60000, now), '45m');
  assert.strictEqual(sl.until(new Date(now + (4 * 1440 + 6 * 60) * 60000).toISOString(), now), '4d6h');
  assert.strictEqual(sl.until(now - 60000, now), '0m');
  assert.strictEqual(sl.until('garbage', now), null);
});

test('parseRemote recognises providers, ssh and https', () => {
  assert.deepStrictEqual(
    (({ provider, slug }) => ({ provider, slug }))(sl.parseRemote('https://github.com/jino-labs/AI-Agent-Framework.git')),
    { provider: 'github', slug: 'jino-labs/AI-Agent-Framework' });
  assert.strictEqual(sl.parseRemote('git@gitlab.com:acme/demo.git').provider, 'gitlab');
  assert.strictEqual(sl.parseRemote('https://bitbucket.org/acme/demo').provider, 'bitbucket');
  const ado = sl.parseRemote('https://dev.azure.com/org/project/_git/repo');
  assert.strictEqual(ado.provider, 'azure');
  assert.strictEqual(ado.slug, 'org/repo');
  assert.strictEqual(sl.parseRemote('https://git.example.com/team/repo.git').provider, 'git');
  assert.strictEqual(sl.parseRemote(null), null);
});

test('branchStyle: default green, feat/ blue, rls/ and tags red, others grey', () => {
  assert.strictEqual(sl.branchStyle('develop', 'develop'), sl.SEG.gitDefault);
  assert.strictEqual(sl.branchStyle('main', null), sl.SEG.gitDefault);
  assert.strictEqual(sl.branchStyle('main', 'develop'), sl.SEG.gitOther);
  assert.strictEqual(sl.branchStyle('feat/x', 'main'), sl.SEG.gitFeat);
  assert.strictEqual(sl.branchStyle('rls/1.0', 'main'), sl.SEG.gitRelease);
  assert.strictEqual(sl.branchStyle('v1.0', null, true), sl.SEG.gitRelease);
  assert.strictEqual(sl.branchStyle('fix/y', 'main'), sl.SEG.gitOther);
});

test('warn colours each limit on its own: >70 orange, >90 red', () => {
  assert.strictEqual(sl.warn(70, 'x'), 'x');
  assert.ok(sl.warn(71, 'x').includes('38;2;255;165;0'));
  assert.ok(sl.warn(91, 'x').includes('38;2;224;108;117'));
});

// ── render ──────────────────────────────────────────────────────────
const NOW = Date.UTC(2026, 0, 1);
const payload = (cwd, extra = {}) => ({
  workspace: { current_dir: cwd },
  model: { display_name: 'Opus 5.5' },
  context_window: { used_percentage: 74, context_window_size: 1000000 },
  rate_limits: { five_hour: { used_percentage: 31, resets_at: NOW / 1000 + 8040 }, seven_day: { used_percentage: 88 } },
  ...extra,
});

test('render without git: two lines, labels, no agent unless given', () => {
  const out = strip(sl.render(payload(base), { now: NOW, withGit: false }));
  const [l1, l2] = out.split('\n');
  assert.ok(l1.startsWith('⠀'), 'line 1 keeps its non-whitespace margin');
  assert.ok(l1.includes('[Opus 5.5]') && !l1.includes('@'));
  assert.ok(l1.includes('Context ') && l1.includes('74% · 1M'));
  assert.strictEqual(l2, 'Session 31% · 2h14m | Weekly 88%');
  assert.ok(strip(sl.render(payload(base, { agent: { name: 'reviewer' } }), { now: NOW, withGit: false })).includes('@reviewer [Opus 5.5]'));
});

test('render with nothing optional drops line 2', () => {
  const out = sl.render({ workspace: { current_dir: base } }, { withGit: false });
  assert.strictEqual(out.split('\n').length, 1);
});

// ── render against real git repos ───────────────────────────────────
function gitAvailable() { try { execFileSync('git', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } }

if (gitAvailable()) {
  const g = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  const repo = path.join(base, 'repo');
  fs.mkdirSync(repo);
  g(repo, 'init', '-q', '-b', 'main');
  g(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init');
  g(repo, 'remote', 'add', 'origin', 'git@gitlab.com:acme/demo.git');
  g(repo, 'branch', 'feat/x');
  g(repo, 'branch', 'rls/1.0');
  g(repo, 'tag', 'v1.0');
  const line2 = (cwd) => sl.render(payload(cwd), { now: NOW }).split('\n')[1];

  test('git: repo segment in provider colour, default branch green', () => {
    const l2 = line2(repo);
    assert.ok(strip(l2).includes('acme/demo'));
    assert.ok(l2.includes(bgOf(sl.SEG.gitlab)));
    assert.ok(l2.includes(bgOf(sl.SEG.gitDefault)));
  });

  test('git: rls/ red, tag red', () => {
    g(repo, 'checkout', '-q', 'rls/1.0');
    assert.ok(line2(repo).includes(bgOf(sl.SEG.gitRelease)));
    g(repo, 'checkout', '-q', 'v1.0');
    const l2 = line2(repo);
    assert.ok(l2.includes(bgOf(sl.SEG.gitRelease)) && strip(l2).includes('v1.0'));
    g(repo, 'checkout', '-q', 'main');
  });

  test('git: dirty marker', () => {
    fs.writeFileSync(path.join(repo, 'new.txt'), 'x');
    assert.ok(strip(line2(repo)).includes('main ●'));
    fs.unlinkSync(path.join(repo, 'new.txt'));
    assert.ok(!strip(line2(repo)).includes('●'));
  });

  test('git: linked worktree on feat/ is blue and shows the worktree', () => {
    const wt = path.join(base, 'wt');
    g(repo, 'worktree', 'add', '-q', wt, 'feat/x');
    const l2 = line2(wt);
    assert.ok(l2.includes(bgOf(sl.SEG.gitFeat)));
    assert.ok(strip(l2).includes('feat/x') && strip(l2).includes('\u{F0645}'));
  });
} else {
  console.log('# git not found: skipped the git render tests');
}

fs.rmSync(base, { recursive: true, force: true });
console.log(`${n} passed`);
