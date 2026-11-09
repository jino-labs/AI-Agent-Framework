#!/usr/bin/env node
// Installs (or removes) the statusline plugin's status line for Claude Code.
//   node install.js               copy statusline.js into the config dir and point statusLine at it
//   node install.js --force       replace a status line that something else configured
//   node install.js --uninstall   remove our statusLine entry and the copied script
//   --config-dir <dir>            target config dir (default: $CLAUDE_CONFIG_DIR or ~/.claude)
//
// The script is copied rather than referenced in place because the plugin cache path changes with
// every plugin version, which would break the statusLine command on each update.
// Exit codes: 0 done, 1 error (nothing written), 2 a foreign status line is configured (nothing written).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPT_NAME = 'statusline.js';
const SOURCE = path.join(__dirname, SCRIPT_NAME);

function parseArgs(argv) {
  const opts = { force: false, uninstall: false, configDir: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') opts.force = true;
    else if (a === '--uninstall') opts.uninstall = true;
    else if (a === '--config-dir') opts.configDir = argv[++i];
    else throw new Error(`Unknown argument: ${a}`);
  }
  opts.configDir = opts.configDir || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  return opts;
}

const commandFor = (configDir) => `node "${path.join(configDir, SCRIPT_NAME).replace(/\\/g, '/')}"`;
const isOurs = (statusLine) => !!statusLine && typeof statusLine.command === 'string'
  && /statusline\.js"?\s*$/.test(statusLine.command) && statusLine.command.includes(SCRIPT_NAME);

function readSettings(file) {
  if (!fs.existsSync(file)) return { settings: {}, raw: null };
  const raw = fs.readFileSync(file, 'utf8');
  if (!raw.trim()) return { settings: {}, raw };
  try { return { settings: JSON.parse(raw), raw }; }
  catch (e) { throw new Error(`${file} is not valid JSON (${e.message}); fix it first, nothing was changed.`); }
}

function writeSettings(file, settings, raw) {
  if (raw !== null) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.writeFileSync(`${file}.bak-${stamp}`, raw);
  }
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
}

function install(opts, log = console.log) {
  const settingsFile = path.join(opts.configDir, 'settings.json');
  const { settings, raw } = readSettings(settingsFile);
  const current = settings.statusLine;
  const command = commandFor(opts.configDir);

  if (current && !isOurs(current) && !opts.force) {
    log(`A different status line is already configured:\n  ${JSON.stringify(current)}\n`
      + 'Nothing was changed. Re-run with --force to replace it.');
    return 2;
  }

  fs.mkdirSync(opts.configDir, { recursive: true });
  fs.copyFileSync(SOURCE, path.join(opts.configDir, SCRIPT_NAME));

  if (current && current.type === 'command' && current.command === command) {
    log(`Updated ${path.join(opts.configDir, SCRIPT_NAME)}; statusLine already points at it.`);
    return 0;
  }
  settings.statusLine = { type: 'command', command };
  writeSettings(settingsFile, settings, raw);
  log(`Installed ${path.join(opts.configDir, SCRIPT_NAME)} and set statusLine in ${settingsFile}`
    + (raw !== null ? ' (previous settings backed up next to it).' : '.'));
  return 0;
}

function uninstall(opts, log = console.log) {
  const settingsFile = path.join(opts.configDir, 'settings.json');
  const { settings, raw } = readSettings(settingsFile);
  const current = settings.statusLine;
  if (current && !isOurs(current) && !opts.force) {
    log(`The configured status line isn't this plugin's:\n  ${JSON.stringify(current)}\n`
      + 'Nothing was changed. Re-run with --force to remove it anyway.');
    return 2;
  }
  if (current) {
    delete settings.statusLine;
    writeSettings(settingsFile, settings, raw);
  }
  for (const f of [SCRIPT_NAME, 'statusline-last.json', 'statusline-debug']) {
    const p = path.join(opts.configDir, f);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  log(current ? `Removed statusLine from ${settingsFile} and the copied script.` : 'No status line was configured; removed any copied files.');
  return 0;
}

module.exports = { parseArgs, install, uninstall, commandFor, isOurs };

if (require.main === module) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const [major] = process.versions.node.split('.').map(Number);
    if (major < 18) console.log(`Warning: Node ${process.versions.node} is old; the status line needs Node 18+.`);
    process.exitCode = opts.uninstall ? uninstall(opts) : install(opts);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
