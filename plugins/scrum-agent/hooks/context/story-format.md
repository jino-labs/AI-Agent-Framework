# User story format reminder (auto-injected)

```
As a <specific persona>, I want <capability> so that <outcome>.
```

- **Persona, not "user"** — `As a returning shopper` beats `As a user`; the role is what makes
  the value claim checkable.
- **The `so that` clause is the point.** If it restates the capability, the real benefit was
  never articulated — dig for it.
- **No solution in the title.** Describe the capability, not the endpoint or the table.
- One story = one persona = one capability. "and"/"or"/a comma-list ≈ two stories.
- Sections in order: story sentence · Context · Acceptance criteria · Out of scope · Open
  questions · Notes.

INVEST: **I**ndependent · **N**egotiable · **V**aluable · **E**stimable · **S**mall ·
**T**estable. Report failures per letter, quoting the offending text and giving a concrete
rewrite — never a bare "fails INVEST".

Reject on sight: `As a developer, I want to refactor…` (no user value — that's a task or
tech-debt item), acceptance criteria that are really a task list, pointed spikes, and any story
bigger than the sprint it targets.

**Never invent product facts.** Personas, business rules and constraints come from the user,
the repo, or a parent item. Missing detail becomes an explicit `> **Open question:**` line.
