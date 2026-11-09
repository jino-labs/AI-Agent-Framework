#!/usr/bin/env node
// Asserts which context snippets inject-context.js picks for a prompt, in .NET and other projects.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const HOOK = path.join(__dirname, 'inject-context.js');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'inject-test-'));
const dotnet = path.join(base, 'dotnet');
const nested = path.join(base, 'nested');
const python = path.join(base, 'python');
fs.mkdirSync(dotnet);
fs.mkdirSync(path.join(nested, 'src', 'Foo.API'), { recursive: true });
fs.mkdirSync(python);
fs.writeFileSync(path.join(dotnet, 'Shop.slnx'), '');
fs.writeFileSync(path.join(nested, 'src', 'Foo.API', 'Foo.API.csproj'), '');
fs.writeFileSync(path.join(python, 'main.py'), '');

function snippets(prompt, dir) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ prompt, cwd: dir }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  if (!r.stdout) return '';
  const text = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  return [...text.matchAll(/^# (.+?) reminder/gm)].map((m) => m[1]).join(' + ');
}

const cases = [
  // Silent outside .NET, whatever the wording
  ['run the test in my python project', python, ''],
  ['fix the CI pipeline timeout', python, ''],
  ['add a migration', python, ''],
  // ...unless .NET is named
  ['add an EF Core migration to my dotnet api', python, 'EF Core migration'],
  // English in a .NET project
  ['add a migration for Order', dotnet, 'EF Core migration'],
  ['add a migration for Order', nested, 'EF Core migration'],
  ['write a unit test for the service', dotnet, 'Testing'],
  ['add a retry to the HttpClient', dotnet, 'HTTP resilience'],
  ['should this DTO be a record struct?', dotnet, 'DTOs, Value Objects & mapping'],
  ['add a Mapster mapping for Order', dotnet, 'DTOs, Value Objects & mapping'],
  ['which layer owns this?', dotnet, 'DDD layering'],
  // Spanish in a .NET project
  ['añade una migración para Pedido', dotnet, 'EF Core migration'],
  ['escribe pruebas unitarias para el servicio', dotnet, 'Testing'],
  ['crea un objeto de valor Dinero', dotnet, 'DTOs, Value Objects & mapping'],
  ['en qué capa va esto', dotnet, 'DDD layering'],
  ['añade resiliencia y reintentos al cliente http', dotnet, 'HTTP resilience'],
  ['añade un filtro de acción', dotnet, 'Middlewares & filters'],
  ['qué código de estado devuelvo', dotnet, 'Result pattern'],
  // Everyday wording doesn't trigger
  ['he agregado un campo al modelo', dotnet, ''],
  ['filter the result list in this view', dotnet, ''],
  ['rename this variable', dotnet, ''],
];

let fail = 0;
for (const [prompt, dir, expected] of cases) {
  const got = snippets(prompt, dir);
  if (got !== expected) fail++;
  console.log(`${got === expected ? 'PASS' : 'FAIL'}  "${prompt}" [${path.basename(dir)}]  (got="${got}", expected="${expected}")`);
}
fs.rmSync(base, { recursive: true, force: true });
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
