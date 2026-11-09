#!/usr/bin/env node
// UserPromptSubmit hook: scan the prompt for keywords and inject the matching context
// snippet(s) as additionalContext. Plugin hooks fire in every project, so it stays silent unless
// the project has a backlog or the prompt is unmistakably about one.
'use strict';
const fs = require('fs');
const path = require('path');

const CTX = path.join(__dirname, 'context');
const MAP = [
  [/\bepics?\b|[eé]picas?\b|\bfeature\b|work item|backlog item|elementos? del backlog|hierarchy|jerarqu[ií]a|azure devops|\bbugs?\b.*\bbacklog\b|\bspikes?\b/, 'work-items.md'],
  [/user stor|\bstory\b|historias? de usuario|\bhistoria\b|\bas a\b.*\bi want\b|\bcomo\b.*\bquiero\b|\binvest\b/, 'story-format.md'],
  [/acceptance criteri|criterios? de aceptaci|gherkin|given.*when.*then|dado.*cuando.*entonces|definition of (ready|done)|definici[oó]n de (listo|hecho|terminado)|\bdo[rd]\b/, 'acceptance-criteria.md'],
  [/estimat|estimar|estimaci|story point|puntos de historia|planning poker|velocit|velocidad|fibonacci|\bsizing\b/, 'estimation.md'],
  [/split (this |the |a |an )?(story|stories|us-)|\btoo big\b|demasiado grande|dividir|partir (la|esta) historia|decompos|descomp|\bslices?\b|breakdown|break down/, 'splitting.md'],
  [/sprint|\bcapacity\b|capacidad del equipo|retrospectiv|velocity/, 'sprint-planning.md'],
  [/\bsync\b|sincroniz|github issue|\bgh\b|tracker|\bdrift\b|desync|out of sync/, 'backlog-sync.md'],
];

const EXPLICIT = /\bscrum\b|\bbacklog\b|user stor|historias? de usuario|sprint|acceptance criteri|criterios? de aceptaci|story point|puntos de historia|planning poker|\bgherkin\b/;
const BACKLOG_DIRS = ['docs/backlog', 'docs/product/backlog', 'docs/product', 'backlog', '.backlog'];

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const prompt = String(input.prompt || '').toLowerCase();
  const matched = MAP.filter(([re]) => re.test(prompt)).map(([, file]) => file);
  if (!matched.length) process.exit(0);

  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  if (!EXPLICIT.test(prompt) && !BACKLOG_DIRS.some((d) => fs.existsSync(path.join(root, d)))) process.exit(0);

  let blob = '';
  for (const file of matched) {
    const f = path.join(CTX, file);
    if (fs.existsSync(f)) blob += `${fs.readFileSync(f, 'utf8')}\n\n`;
  }
  if (!blob) process.exit(0); // nothing matched -> add no context

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: blob },
  }));
  process.exit(0);
});
