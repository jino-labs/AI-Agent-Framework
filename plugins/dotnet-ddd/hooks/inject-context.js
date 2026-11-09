#!/usr/bin/env node
// UserPromptSubmit hook: scan the prompt for keywords and inject the matching context
// snippet(s) as additionalContext. Plugin hooks fire in every project, so it stays silent unless
// the project looks like .NET or the prompt names .NET explicitly.
'use strict';
const fs = require('fs');
const path = require('path');

const CTX = path.join(__dirname, 'context');
const MAP = [
  [/\bddd\b|\baggregate|bounded context|domain service|clean architecture|\blayers?\b|\bcapas?\b|arquitectura limpia|servicio de dominio|nuevo agregado|ra[ií]z de agregado|agregado de dominio/, 'ddd-layers.md'],
  [/unit of work|unitofwork|savechanges|\btransaction|unidad de trabajo|\btransacci[oó]n/, 'unit-of-work.md'],
  [/migration|ef core|dbcontext|\bmigrate\b|database update|migraci[oó]n|\bmigrar\b/, 'efcore-migrations.md'],
  [/\btests?\b|xunit|coverage|\bmocks?\b|\bpruebas?\b|cobertura/, 'testing.md'],
  [/result pattern|result<|result\.(ok|fail)|errortype|error type|self-contained error|patr[oó]n result|tipo de error|http status|c[oó]digo de estado|problemdetails/, 'result-pattern.md'],
  [/resilience|\bretry\b|circuit breaker|\bpolly\b|httpclient|\btimeout\b|resiliencia|reintentos?\b|cliente http/, 'resilience.md'],
  [/middleware|action filter|result filter|\bfilter attribute|filtro de acci[oó]n|\bfiltros?\b|request pipeline/, 'middleware-filters.md'],
  [/\bdtos?\b|record struct|value objects?|objetos? de valor|mapster|\bmapping\b|\bmapeo\b/, 'dtos-mapping.md'],
];

const EXPLICIT_DOTNET = /\bdotnet\b|\.net\b|\bc#|\basp\.?net\b|\bef core\b/;
const DOTNET_FILE = /\.(sln|slnx|csproj|fsproj)$|^global\.json$/i;
const SKIP_DIR = new Set(['.git', 'node_modules', 'bin', 'obj', 'dist', 'build', 'vendor', '.venv', 'venv']);

function looksLikeDotnet(dir, depth = 3) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return false; }
  if (entries.some((e) => e.isFile() && DOTNET_FILE.test(e.name))) return true;
  if (depth === 0) return false;
  return entries.some((e) => e.isDirectory() && !SKIP_DIR.has(e.name)
    && looksLikeDotnet(path.join(dir, e.name), depth - 1));
}

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const prompt = String(input.prompt || '').toLowerCase();
  const matched = MAP.filter(([re]) => re.test(prompt)).map(([, file]) => file);
  if (!matched.length) process.exit(0);

  const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  if (!EXPLICIT_DOTNET.test(prompt) && !looksLikeDotnet(projectDir)) process.exit(0);

  let blob = '';
  for (const file of matched) {
    const f = path.join(CTX, file);
    if (fs.existsSync(f)) blob += `${fs.readFileSync(f, 'utf8')}\n\n`;
  }
  if (!blob) process.exit(0);

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: blob },
  }));
  process.exit(0);
});
