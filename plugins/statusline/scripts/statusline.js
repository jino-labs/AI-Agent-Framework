#!/usr/bin/env node
// Claude Code status line: two powerline lines drawn with Nerd Font glyphs.
//   L1:  <os>  [path] [@agent [model]] [Context bar % · size]
//   L2:  [provider owner/repo] [branch ● worktree]  Session x% · reset | Weekly y%
// Reads the status line JSON Claude Code sends on stdin and writes the two lines to stdout.
// Every segment is optional: a missing field or a failing git call just drops that segment.
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
const RST = '\x1b[0m';

// ── colours (truecolor) ─────────────────────────────────────────────
const fg = (r, g, b) => `\x1b[38;2;${r};${g};${b}m`;
const bg = (r, g, b) => `\x1b[48;2;${r};${g};${b}m`;
const paint = (rgb) => (s) => `${fg(...rgb)}${s}${RST}`;

const DARK = [20, 20, 20], LIGHT = [230, 230, 230], WHITE = [255, 255, 255];
const SEG = {
  path: { bg: [97, 175, 239], fg: DARK },
  model: { bg: [40, 42, 54], fg: LIGHT },
  context: { bg: [28, 30, 38], fg: LIGHT },
  // repo segment: provider colour
  github: { bg: [0, 0, 0], fg: WHITE },
  gitlab: { bg: [252, 109, 38], fg: WHITE },
  bitbucket: { bg: [38, 132, 255], fg: WHITE },
  azure: { bg: [0, 120, 212], fg: WHITE },
  gitGeneric: { bg: [240, 80, 50], fg: WHITE },
  // branch segment: branch-type colour
  gitDefault: { bg: [152, 195, 121], fg: DARK },
  gitFeat: { bg: [97, 175, 239], fg: DARK },
  gitRelease: { bg: [224, 108, 117], fg: DARK },
  gitOther: { bg: [128, 128, 128], fg: DARK },
};
const OS_FG = WHITE;
const SEPARATOR = paint([128, 128, 128])(' | ');
const WARN = [255, 165, 0], DANGER = [224, 108, 117];

// ── icons (Nerd Font) ───────────────────────────────────────────────
const I = {
  os: process.platform === 'win32' ? '' : process.platform === 'darwin' ? '' : '',
  folder: '',
  arrow: '',
  github: '',
  gitlab: '',
  bitbucket: '',
  azure: '',
  git: '',
  branch: '',
  tag: '',
  worktree: '\u{F0645}',
  dirty: '●',
  // Braille blank: renders empty but isn't whitespace, so Claude Code's trimming keeps the margin.
  margin: '⠀',
};

// ── helpers ─────────────────────────────────────────────────────────
function git(cwd, ...args) {
  try {
    return execFileSync('git', ['--no-optional-locks', '-C', cwd, ...args], {
      encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    }).trim();
  } catch { return null; }
}

const num = (v) => (v === null || v === undefined || v === '' || isNaN(+v) ? null : +v);
const clamp = (p) => Math.max(0, Math.min(100, p));

// Smooth block bar: 10 cells with 1/8 partial blocks.
const PARTIAL = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];
function bar(p, cells = 10) {
  p = clamp(p);
  const eighths = Math.round((p / 100) * cells * 8);
  const full = Math.floor(eighths / 8);
  const part = PARTIAL[eighths % 8];
  const empty = cells - full - (part ? 1 : 0);
  return '█'.repeat(full) + part + '░'.repeat(empty) + ` ${Math.round(p)}%`;
}

function humanTokens(n) {
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return `${n}`;
}

// resets_at may be epoch seconds, epoch milliseconds or an ISO string.
function toDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' || /^\d+$/.test(String(v))) {
    const n = +v;
    return new Date(n < 1e12 ? n * 1000 : n);
  }
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

// Time left, smallest unit minutes: 4d6h, 2h14m, 45m.
function until(v, now = Date.now()) {
  const d = toDate(v);
  if (!d) return null;
  let m = Math.max(0, Math.ceil((d - now) / 60000));
  const days = Math.floor(m / 1440); m -= days * 1440;
  const h = Math.floor(m / 60); m -= h * 60;
  if (days) return `${days}d${h}h`;
  if (h) return `${h}h${m}m`;
  return `${m}m`;
}

function shortPath(p) {
  if (!p) return '';
  return p.toLowerCase().startsWith(HOME.toLowerCase()) ? '~' + p.slice(HOME.length) : p;
}

// Powerline segments: [{ s: { bg, fg }, text }]
function powerline(parts) {
  let out = '';
  parts.forEach((p, i) => {
    const next = parts[i + 1];
    out += bg(...p.s.bg) + fg(...p.s.fg) + ` ${p.text} `;
    out += (next ? bg(...next.s.bg) : RST) + fg(...p.s.bg) + I.arrow;
  });
  return out + RST;
}

function parseRemote(url) {
  if (!url) return null;
  let host, segs;
  const ssh = url.match(/^[\w.-]+@([^:]+):(.+)$/);
  if (ssh) { host = ssh[1]; segs = ssh[2].split('/'); }
  else {
    try { const u = new URL(url); host = u.hostname; segs = u.pathname.split('/'); } catch { return null; }
  }
  segs = segs.filter(Boolean).map((x) => x.replace(/\.git$/, ''));
  let icon = I.git, s = SEG.gitGeneric, provider = 'git';
  if (/github/i.test(host)) { icon = I.github; s = SEG.github; provider = 'github'; }
  else if (/gitlab/i.test(host)) { icon = I.gitlab; s = SEG.gitlab; provider = 'gitlab'; }
  else if (/bitbucket/i.test(host)) { icon = I.bitbucket; s = SEG.bitbucket; provider = 'bitbucket'; }
  else if (/azure|visualstudio/i.test(host)) {
    icon = I.azure; s = SEG.azure; provider = 'azure';
    segs = segs.filter((x) => x !== '_git');
  }
  if (!segs.length) return null;
  const repo = segs[segs.length - 1];
  const owner = segs.length > 1 ? segs[0] : null;
  const slug = owner ? `${owner}/${repo}` : repo;
  return { provider, slug, s, text: `${icon} ${slug}` };
}

// default → green, feat/ → blue, rls/ or a tag → red, anything else → grey.
function branchStyle(ref, defaultBranch, isTag = false) {
  if (isTag) return SEG.gitRelease;
  const isDefault = defaultBranch ? ref === defaultBranch : ref === 'main' || ref === 'master';
  if (isDefault) return SEG.gitDefault;
  if (/^feat\//.test(ref)) return SEG.gitFeat;
  if (/^rls\//.test(ref)) return SEG.gitRelease;
  return SEG.gitOther;
}

// Two powerline segments: repo (provider colour) + branch (branch-type colour).
function gitSegments(cwd) {
  const info = git(cwd, 'rev-parse', '--show-toplevel', '--git-dir', '--git-common-dir', '--abbrev-ref', 'HEAD');
  if (!info) return [];
  const [top, gitDir, commonDir, ref] = info.split(/\r?\n/);

  const repoSeg = parseRemote(git(cwd, 'remote', 'get-url', 'origin'))
    || { s: SEG.gitGeneric, text: `${I.git} ${path.basename(top)}` };

  const parts = [];
  let s;
  if (ref && ref !== 'HEAD') {
    const def = git(cwd, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
    s = branchStyle(ref, def ? def.replace(/^origin\//, '') : null);
    parts.push(`${I.branch} ${ref}`);
  } else {
    const tag = git(cwd, 'describe', '--tags', '--exact-match');
    s = tag ? branchStyle(tag, null, true) : SEG.gitOther;
    parts.push(tag ? `${I.tag} ${tag}` : `${I.branch} ${git(cwd, 'rev-parse', '--short', 'HEAD') || 'detached'}`);
  }
  if (git(cwd, 'status', '--porcelain', '--untracked-files=normal')) parts[0] += ` ${I.dirty}`;

  const abs = (p) => path.resolve(cwd, p || '');
  if (gitDir && commonDir && abs(gitDir).toLowerCase() !== abs(commonDir).toLowerCase()) {
    parts.push(`${I.worktree} ${shortPath(path.normalize(top))}`);
  }
  return [repoSeg, { s, text: parts.join(' ') }];
}

// Each limit warns on its own: orange above 70%, red above 90%.
function warn(p, text) {
  if (p > 90) return paint(DANGER)(text);
  if (p > 70) return paint(WARN)(text);
  return text;
}

// ── render ──────────────────────────────────────────────────────────
function render(j, { now = Date.now(), withGit = true } = {}) {
  const cwd = j.workspace?.current_dir || j.cwd || process.cwd();

  const l1 = [{ s: SEG.path, text: `${I.folder} ${shortPath(cwd)}` }];
  const who = [];
  if (j.agent?.name) who.push('@' + j.agent.name);
  if (j.model?.display_name) who.push(`[${j.model.display_name}]`);
  if (who.length) l1.push({ s: SEG.model, text: who.join(' ') });
  const ctx = num(j.context_window?.used_percentage);
  if (ctx !== null) {
    const size = num(j.context_window?.context_window_size);
    l1.push({ s: SEG.context, text: 'Context ' + bar(ctx) + (size ? ' · ' + humanTokens(size) : '') });
  }

  const l2 = [];
  if (withGit) { try { l2.push(...gitSegments(cwd)); } catch {} }
  const limits = [];
  const five = j.rate_limits?.five_hour, seven = j.rate_limits?.seven_day;
  const s = num(five?.used_percentage);
  if (s !== null) {
    const r = until(five?.resets_at, now);
    limits.push(warn(s, `Session ${Math.round(clamp(s))}%` + (r ? ' · ' + r : '')));
  }
  const w = num(seven?.used_percentage);
  if (w !== null) limits.push(warn(w, `Weekly ${Math.round(clamp(w))}%`));

  // OS icon sits on the terminal background; the arrow after it is drawn in reverse video so the
  // glyph takes the terminal's own background colour and the cell takes the path blue.
  const osArrow = fg(...SEG.path.bg) + '\x1b[7m' + I.arrow + RST;
  const line1 = I.margin + fg(...OS_FG) + I.os + RST + ' ' + osArrow + powerline(l1);
  const line2 = [l2.length ? powerline(l2) : '', limits.join(SEPARATOR)].filter(Boolean).join(' ');
  return [line1, line2].filter(Boolean).join('\n');
}

function main(raw) {
  let j = {};
  try { j = JSON.parse(raw || '{}'); } catch {}
  // Touch <config>/statusline-debug to capture the last payload in statusline-last.json.
  if (fs.existsSync(path.join(CONFIG_DIR, 'statusline-debug'))) {
    try { fs.writeFileSync(path.join(CONFIG_DIR, 'statusline-last.json'), raw); } catch {}
  }
  process.stdout.write(render(j));
}

module.exports = { bar, humanTokens, until, parseRemote, branchStyle, warn, render, SEG };

if (require.main === module) {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => (buf += d));
  process.stdin.on('end', () => main(buf));
}
