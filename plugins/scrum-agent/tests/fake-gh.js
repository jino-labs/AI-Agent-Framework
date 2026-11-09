// Test support: replaces `gh` with an in-memory GitHub persisted to $FAKE_GH. Load it with
// `node -r`, so the real engine runs end to end without any network. Mirrors real `gh` output
// shapes: labels as {name}, an unknown label failing the call, and the GraphQL error text for an
// issue that doesn't exist.
'use strict';
const cp = require('child_process');
const fs = require('fs');

const real = cp.execFileSync;
const opt = (args, name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const all = (args, name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const fail = (message) => Object.assign(new Error(message), { stderr: message });

cp.execFileSync = function execFileSync(cmd, args, opts) {
  if (cmd !== 'gh') return real(cmd, args, opts);
  const db = JSON.parse(fs.readFileSync(process.env.FAKE_GH, 'utf8'));
  const save = () => fs.writeFileSync(process.env.FAKE_GH, JSON.stringify(db));
  const [a, b] = args;
  const toJson = (i) => ({ ...i, labels: i.labels.map((name) => ({ name })) });
  const checkLabels = (ls) => {
    for (const l of ls) if (!db.labels.includes(l)) throw fail(`could not add label: '${l}' not found`);
  };

  if (a === 'auth') return '';
  if (a === 'label' && b === 'list') return JSON.stringify(db.labels.map((name) => ({ name })));
  if (a === 'label' && b === 'create') { db.labels.push(args[2]); db.calls.push(`label ${args[2]}`); save(); return ''; }
  if (a === 'issue' && b === 'list') {
    const limit = parseInt(opt(args, '--limit'), 10);
    return JSON.stringify([...db.issues].sort((x, y) => y.number - x.number).slice(0, limit).map(toJson));
  }
  if (a === 'issue' && b === 'view') {
    const issue = db.issues.find((i) => String(i.number) === args[2]);
    if (!issue) throw fail(`GraphQL: Could not resolve to an issue or pull request with the number of ${args[2]}. (repository.issue)`);
    return JSON.stringify(toJson(issue));
  }
  if (a === 'issue' && b === 'create') {
    const labels = all(args, '--label');
    checkLabels(labels);
    const number = db.next++;
    const url = `https://github.com/o/r/issues/${number}`;
    db.issues.push({ number, url, state: 'OPEN', title: opt(args, '--title'), body: fs.readFileSync(opt(args, '--body-file'), 'utf8'), labels, author: { login: 'bot' } });
    db.calls.push(`create #${number}`);
    save();
    return `${url}\n`;
  }
  if (a === 'issue' && b === 'edit') {
    const issue = db.issues.find((i) => String(i.number) === args[2]);
    const add = all(args, '--add-label');
    checkLabels(add);
    const remove = all(args, '--remove-label');
    issue.title = opt(args, '--title');
    issue.body = fs.readFileSync(opt(args, '--body-file'), 'utf8');
    issue.labels = [...new Set([...issue.labels, ...add])].filter((l) => !remove.includes(l));
    db.calls.push(`edit #${issue.number}`);
    save();
    return '';
  }
  throw fail(`fake gh: unsupported command: ${args.join(' ')}`);
};
