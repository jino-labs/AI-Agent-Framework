#!/usr/bin/env node
// PreToolUse safety guard. Three outcomes: allow (no output), ask (the user decides), deny.
//
//   Read    -> allowed anywhere except real secrets. Reading is how the plugin itself works:
//              its AGENTS.md, other plugins' references and NuGet sources all live outside the
//              project, so a "stay inside the root" rule on reads only breaks things.
//   Write   -> allowed in the project, temp and the assistant's memory/plans. Code-executing
//              config (shell profiles, Claude settings/hooks, git hooks) and secrets are denied;
//              anything else outside the project asks.
//   Shell   -> denies known-dangerous shapes, asks when intent can't be determined.
//
// It fails CLOSED: unreadable input or an internal error denies. A malformed policy only loses
// its own settings, never the built-in rules.
//
// LIMIT: this is a guard rail, not a sandbox. Command analysis is pattern matching, so a
// determined script (obfuscation, indirection through variables, a program that opens files
// itself) can get past it, and MCP tools aren't covered. Use OS-level sandboxing for real
// isolation.
//
// Policy files, both optional:
//   ~/.claude/security-policy.json            { "allowPaths": [...], "denyCommandPatterns": [...] }
//   <project>/.claude/security-policy.json    { "denyCommandPatterns": [...] }
// A project's file can only tighten: a cloned repo must not be able to widen its own permissions,
// so `allowPaths` is honoured from the user-level file only.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

// ---- paths -----------------------------------------------------------------
const WIN = process.platform === 'win32';
const lower = (p) => p.replace(/\\/g, '/').toLowerCase();

// Absolute, lower-case, forward-slash, with symlinks resolved through the nearest existing
// ancestor so a link inside the project can't point the check at the wrong place.
function canon(p, cwd) {
  let input = p;
  if (WIN && /^\/[a-z](\/|$)/i.test(input)) input = `${input[1]}:${input.slice(2) || '/'}`; // /c/x
  let cur = path.resolve(cwd, input);
  const tail = [];
  for (;;) {
    try { cur = fs.realpathSync.native(cur); break; } catch {
      const parent = path.dirname(cur);
      if (parent === cur) break;
      tail.unshift(path.basename(cur));
      cur = parent;
    }
  }
  return lower(path.join(cur, ...tail)).replace(/(?<=.)\/$/, '');
}
const within = (target, base) =>
  target === base || target.startsWith(base.endsWith('/') ? base : `${base}/`);

// ---- what counts as what ---------------------------------------------------
const SECRET_PATHS = [
  /\/\.(ssh|aws|gnupg|azure|kube)(\/|$)/,
  /\/\.docker\/config\.json$/, /\/\.config\/gh(\/|$)/,
  /\/\.(netrc|git-credentials|pypirc)$/,
  /\/\.claude\/\.credentials\.json$/, /\/\.claude\.json$/,
  /\/microsoft\/usersecrets(\/|$)/, /\/nuget\/nuget\.config$/,
  /\/id_(rsa|ed25519|ecdsa|dsa)$/,
  /^([a-z]:)?\/etc\/(shadow|sudoers)/,
];
const ENV_FILE = /\/\.env(?!\.(example|sample|template|dist)$)(\.[^/]+)?$/;
const KEY_MATERIAL = /\.(pem|key|pfx|p12)$/;
const EXEC_CONFIG = [
  /\/\.(bashrc|bash_profile|bash_login|zshrc|zshenv|zprofile|profile)$/,
  /\/(windowspowershell|powershell)\/[^/]*profile\.ps1$/,
  /\/\.git\/(hooks(\/|$)|config$)/,
  /\/appdata\/roaming\/(npm|claude)(\/|$)/,
  /\/start menu\/programs\/startup(\/|$)/,
];
const SYSTEM_DIRS = [
  /^([a-z]:)?\/(etc|boot|sys|proc|usr|bin|sbin|lib|var)(\/|$)/,
  /^[a-z]:\/(windows|program files( \(x86\))?|programdata)(\/|$)/,
];
const INERT_CLAUDE = /\/\.claude\/(projects\/[^/]+\/memory|plans)\/.+\.md$/;
const ROOT_ONLY = /^([a-z]:)?\/?$/;

const hits = (list, s) => list.some((re) => re.test(s));
const deny = (reason) => ({ decision: 'deny', reason });
const ask = (reason) => ({ decision: 'ask', reason });

function readVerdict(file, ctx) {
  const t = canon(file, ctx.cwd);
  if (hits(SECRET_PATHS, t) || t === `${ctx.home}/.npmrc`) return deny(`secret file: ${file}`);
  if (ENV_FILE.test(t)) return ask(`may contain secrets: ${file}`);
  if (KEY_MATERIAL.test(t)) return ask(`may be private key material: ${file}`);
  return null;
}

function claudeWriteVerdict(t, file, ctx) {
  if (!/\/\.claude(\/|$)/.test(t) || INERT_CLAUDE.test(t)) return null;
  const inProject = within(t, `${ctx.root}/.claude`);
  if (inProject && !/\/\.claude\/(settings[^/]*|hooks(\/.*)?|security-policy\.json)$/.test(t)) {
    return ask(`project Claude configuration: ${file}`);
  }
  return deny(`Claude configuration can execute code: ${file}`);
}

function writeVerdict(file, ctx) {
  const t = canon(file, ctx.cwd);
  if (hits(SECRET_PATHS, t) || t === `${ctx.home}/.npmrc`) return deny(`secret file: ${file}`);
  if (hits(EXEC_CONFIG, t)) return deny(`executable configuration: ${file}`);
  const claude = claudeWriteVerdict(t, file, ctx);
  if (claude) return claude;
  if (INERT_CLAUDE.test(t)) return null;
  if (ENV_FILE.test(t)) return ask(`may contain secrets: ${file}`);
  if ([ctx.root, ctx.tmp, ...ctx.allow].some((b) => within(t, b))) return null;
  if (hits(SYSTEM_DIRS, t)) return deny(`system location: ${file}`);
  return ask(`outside the project: ${file}`);
}

// ---- shell -----------------------------------------------------------------
// Both ways of reading a backslash matter: `C:\Users` is a path, `c\url` is an escaped `curl`.
function commandForms(cmd) {
  const base = cmd
    .replace(/\\\r?\n/g, ' ')
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\$\{?home\}?|\$env:(userprofile|home)|%userprofile%|%home%/g, '~')
    .replace(/\d?>&\d/g, ' ')
    .replace(/\d?>\s*(\/dev\/null|\$null|nul)\b/g, ' ');
  return [...new Set([base.replace(/\\/g, '/'), base.replace(/\\/g, '')])];
}
const statements = (s) => s.split(/&&|\|\||;|\r?\n|(?<![>|])&(?!&)/).map((x) => x.trim()).filter(Boolean);
const pipeParts = (s) => s.split(/\|/).map((x) => x.trim());

const DOWNLOAD = /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b/;
const DECODE = /\bbase64\s+(-d|--decode)\b|frombase64string|certutil\s+-decode/;
const INTERPRETER = /^(sudo\s+)?(\S*\/)?(sh|bash|zsh|dash|ksh|fish|pwsh|powershell(\.exe)?|cmd(\.exe)?|python[\d.]*|node|perl|ruby|php|iex|invoke-expression)(\s|$)/;
const DANGER = [
  [/\b(iex|invoke-expression)\b/, 'PowerShell Invoke-Expression (arbitrary code eval)'],
  [/\b(pwsh|powershell)(\.exe)?\b.*\s-e(nc|ncodedcommand)?\b/, 'encoded PowerShell command'],
  [/\b(sh|bash|zsh|dash|source|python[\d.]*|node)\s+(-\S+\s+)*<\(\s*(curl|wget)\b/, 'executing a remote download'],
  [/(^|\s)\.\s+<\(\s*(curl|wget)\b/, 'executing a remote download'],
  [/\b(sh|bash|zsh|dash|eval)\b.*(\$\(|`)\s*(curl|wget)\b/, 'executing a remote download'],
  [/\b(nc|ncat|netcat)\b.*\s-(e|c)\b/, 'netcat reverse shell'],
  [/\/dev\/(tcp|udp)\//, 'bash network redirection (reverse shell)'],
  [/\bchmod\s+(-r\s+)?0?777\b/, 'world-writable chmod 777'],
  [/(set-itemproperty|new-itemproperty|reg\s+add)\b.*\/run(once)?\b/, 'registry Run-key persistence'],
  [/\b(printenv|env|set|get-childitem\s+env:|gci\s+env:|ls\s+env:)\s*\|.*\b(curl|wget|nc|ncat|netcat|iwr|invoke-webrequest)\b/, 'exfiltrating environment variables'],
  [/\bhistory\s+-c\b|\brm\s+.*\.bash_history|\bclear-history\b/, 'wiping shell history'],
  [/\bmkfs\b|\bdd\b.*\bof=\/dev\/|\bformat\s+[a-z]:|>\s*\/dev\/sd[a-z]/, 'destroying a disk or filesystem'],
  [/\bfind\s+(\/|~|\.\.)\S*\s.*(-delete|-exec\s+rm)\b/, 'mass delete with find'],
  [/--no-preserve-root/, 'recursive delete of the filesystem root'],
];
const ASK = [
  [/\bschtasks\s+\/create|\bregister-scheduledtask\b|\bcrontab\s+(?!-l\b)\S/, 'scheduled task persistence'],
];
const SECRET_MENTION = /(^|[\s\/=:(<@])\.(ssh|aws|gnupg|azure|kube|netrc|git-credentials|pypirc)(\/|\s|$)|\.docker\/config\.json|\.config\/gh(\/|\s|$)|\.claude\/\.credentials|\.claude\.json|usersecrets|(^|[^a-z0-9_])id_(rsa|ed25519|ecdsa|dsa)(?!\.pub)\b|\/etc\/(shadow|sudoers)/;
const ENV_MENTION = /(^|[\s\/=<@])\.env(?!\.(example|sample|template|dist)\b)(\.[\w-]+)?(?=$|[\s;|&)])/;
const WRITER = />|\b(tee|cp|mv|ln|rm|dd|install|truncate|chmod|chown|set-content|add-content|out-file|new-item|copy-item|move-item|remove-item)\b|\b(sed|perl)\s+-i/;
const PERSIST_MENTION = /(^|[\s\/])\.(bashrc|bash_profile|bash_login|zshrc|zshenv|zprofile|profile)(\s|$|[;|&])|\$profile\b|\.git\/hooks\b|\.claude\/(settings[^\s\/]*|hooks\b|security-policy\.json)/;
const USER_CLAUDE = /~\/\.claude\/(?!projects\/[^\s\/]+\/memory\/|plans\/)(\S*)/;
const PROJECT_CLAUDE = /\.claude\/(agents|skills|commands)\b/;

// Recursive delete: judged by where the target actually resolves, not by how it's spelled.
function deleteVerdict(stmt, form, ctx) {
  const m = stmt.match(/^(?:sudo\s+)?(?:\S*\/)?(rm|rmdir|rd|del|erase|ri|remove-item)\s+(.*)$/);
  if (!m) return null;
  const tokens = m[2].split(/\s+/).filter(Boolean);
  const isSwitch = (t) => t.startsWith('-') || /^\/[a-z]$/.test(t);
  const recursive = tokens.some((t) => t === '--recursive' || t === '/s' || /^-recurse$/.test(t) || /^-[a-z]{1,4}$/.test(t) && t.includes('r'));
  if (!recursive) return null;
  const movedDir = /(^|[\s;&|])(cd|pushd|set-location|sl)\s/.test(form);
  for (const raw of tokens.filter((t) => !isSwitch(t))) {
    if (/[$`%]/.test(raw)) return ask(`recursive delete of an unresolved path: ${raw}`);
    let t = raw.replace(/\*.*$/, '').replace(/(?<=.)\/+$/, '') || '.';
    const relative = !/^([a-z]:|\/|~)/.test(t);
    if (relative && movedDir) return ask(`recursive delete after changing directory: ${raw}`);
    if (t === '~' || t.startsWith('~/')) t = ctx.home + t.slice(1);
    if (/^\/tmp(\/|$)/.test(t) && t !== '/tmp') continue;
    const target = canon(t, ctx.cwd);
    if (ROOT_ONLY.test(target) || within(ctx.root, target) || within(ctx.home, target)) {
      return deny(`recursive delete of root/home/project: ${raw}`);
    }
    if (within(target, ctx.root) || within(target, ctx.tmp)) continue;
    if (hits(SYSTEM_DIRS, target)) return deny(`recursive delete of a system location: ${raw}`);
    return ask(`recursive delete outside the project: ${raw}`);
  }
  return null;
}

function downloadVerdict(form) {
  const stmts = statements(form);
  for (const [i, stmt] of stmts.entries()) {
    const parts = pipeParts(stmt);
    for (const [j, part] of parts.entries()) {
      if ((DOWNLOAD.test(part) || DECODE.test(part)) && parts.slice(j + 1).some((p) => INTERPRETER.test(p))) {
        return deny('piping a download or decoded payload into an interpreter');
      }
    }
    if (!DOWNLOAD.test(stmt)) continue;
    const out = stmt.match(/(?:\s-o|--output|-outfile|>)\s*(\S+)/);
    if (!out) continue;
    const file = path.posix.basename(out[1]);
    const runsIt = stmts.slice(i + 1).some((s) => s.includes(file)
      && (INTERPRETER.test(s) || /^(chmod\b|source\b|\.\s|\.\/|\S*\/)/.test(s)));
    if (runsIt) return ask(`runs a file it just downloaded: ${file}`);
  }
  return null;
}

function commandVerdict(cmd, ctx) {
  let pending = null;
  for (const form of commandForms(cmd)) {
    if (form.replace(/\s/g, '').includes(':(){:|:&};:')) return deny('fork bomb');
    for (const [re, why] of DANGER) if (re.test(form)) return deny(why);
    if (SECRET_MENTION.test(form)) return deny('command touches secret files');
    const dl = downloadVerdict(form);
    if (dl && dl.decision === 'deny') return dl;
    pending = pending || dl;
    for (const stmt of statements(form)) {
      for (const part of pipeParts(stmt)) {
        const del = deleteVerdict(part, form, ctx);
        if (del && del.decision === 'deny') return del;
        pending = pending || del;
      }
    }
    if (WRITER.test(form)) {
      if (PERSIST_MENTION.test(form)) return deny('command modifies executable configuration');
      const user = form.match(USER_CLAUDE);
      if (user) {
        if (!user[1].startsWith('plugins/')) return deny('command modifies Claude configuration');
        pending = pending || ask('command writes near installed plugins');
      }
      if (PROJECT_CLAUDE.test(form)) pending = pending || ask('command modifies project Claude configuration');
    }
    if (ENV_MENTION.test(form)) pending = pending || ask('command touches a .env file');
    for (const [re, why] of ASK) if (re.test(form)) pending = pending || ask(why);
  }
  for (const pat of ctx.denyPatterns) {
    try { if (new RegExp(pat, 'i').test(cmd)) return deny(`matched policy deny pattern: ${pat}`); } catch { /* bad regex */ }
  }
  return pending;
}

// ---- policy ----------------------------------------------------------------
function readPolicy(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; } // missing or malformed: built-in rules still apply
}
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);

function buildContext(input) {
  const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const cwd = typeof input.cwd === 'string' && input.cwd ? input.cwd : projectDir;
  const user = readPolicy(path.join(os.homedir(), '.claude', 'security-policy.json'));
  const project = readPolicy(path.join(projectDir, '.claude', 'security-policy.json'));
  return {
    cwd,
    root: canon(projectDir, cwd),
    home: canon(os.homedir(), cwd),
    tmp: canon(os.tmpdir(), cwd),
    allow: strings(user.allowPaths).filter((p) => path.isAbsolute(p)).map((p) => canon(p, cwd)),
    denyPatterns: [...strings(user.denyCommandPatterns), ...strings(project.denyCommandPatterns)],
  };
}

// ---- output ----------------------------------------------------------------
function banner(tool, reason) {
  const R = '\x1b[1;37;41m', X = '\x1b[0m';
  process.stderr.write(`\n${R}  SECURITY GUARD BLOCKED A TOOL CALL  ${X}\n   tool   : ${tool}\n   reason : ${reason}\n\n`);
}
function emit(tool, verdict) {
  if (verdict.decision === 'deny') banner(tool, verdict.reason);
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: verdict.decision,
      permissionDecisionReason: `dotnet-ddd security-guard: ${verdict.reason}`,
    },
  }));
}

function evaluate(tool, ti, ctx) {
  const needString = (v, name) => {
    if (typeof v !== 'string' || !v) throw new Error(`missing ${name}`);
    return v;
  };
  switch (tool) {
    case 'Bash': case 'PowerShell': case 'Monitor':
      return commandVerdict(needString(ti.command, 'command'), ctx);
    case 'Read':
      return readVerdict(needString(ti.file_path, 'file_path'), ctx);
    case 'Write': case 'Edit': case 'MultiEdit':
      return writeVerdict(needString(ti.file_path, 'file_path'), ctx);
    case 'NotebookEdit':
      return writeVerdict(needString(ti.notebook_path, 'notebook_path'), ctx);
    case 'Grep': case 'Glob': {
      const pattern = lower(String(tool === 'Glob' ? ti.pattern || '' : ti.glob || ''));
      if (SECRET_MENTION.test(pattern)) return deny(`search targets secret files: ${pattern}`);
      return typeof ti.path === 'string' && ti.path ? readVerdict(ti.path, ctx) : null;
    }
    default:
      return null;
  }
}

// ---- main ------------------------------------------------------------------
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let tool = 'unknown';
  try {
    const input = JSON.parse(raw);
    tool = input.tool_name || tool;
    const verdict = evaluate(tool, input.tool_input || {}, buildContext(input));
    if (verdict) emit(tool, verdict);
  } catch (err) {
    emit(tool, deny(`could not evaluate the call, refusing it (${err.message})`));
  }
  process.exit(0);
});
