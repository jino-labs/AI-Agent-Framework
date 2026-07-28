# AI Agent Framework

A general-purpose **marketplace of AI agents and skills** — installable as **Claude Code
plugins** (via a plugin marketplace) and/or as **GitHub Copilot instruction files**, so the
same knowledge applies in both tools. It currently contains one plugin:

| Plugin | Domain | Source |
|---|---|---|
| **`car-agent`** | **Car anatomy & mechanics reference knowledge** — components, categories/segments, trade-offs. Answers questions / writes content; doesn't scaffold code. | [`SKILL.md`](./plugins/car-agent/skills/anatomia-coche/SKILL.md) |

## `car-agent` plugin

A pure knowledge plugin — no agents, hooks, or MCP, just a skill Claude (or Copilot) loads
when the topic comes up.

| Component | What it does |
|---|---|
| **Skills** | `/car-agent:anatomia-coche` — car anatomy/mechanics reference (engine & fuel, wheels & tyres, lighting, transmission & brakes, suspension & steering, body & exterior, body-type/segment classification), with per-topic reference files under `skills/anatomia-coche/references/`. Auto-triggers on car-component questions even without an explicit invocation. |
| **Copilot** | `.github/instructions/car-agent.instructions.md` (`applyTo: "**"` — repo-wide, since it's topic knowledge rather than file-type-scoped). |

## Install — Claude Code

From a clone of this repo (local-path marketplace):

```shell
/plugin marketplace add .
/plugin install car-agent@jino-agents
```

Or, once pushed to GitHub, by repo:

```shell
/plugin marketplace add jino-labs/AI-Agent-Framework
/plugin install car-agent@jino-agents
```

Try it: `/car-agent:anatomia-coche turbo vs atmosférico`, or just ask "qué diferencia hay entre
un SUV y una berlina" and the skill engages automatically.

### Develop / test locally without installing

```shell
claude --plugin-dir ./plugins/car-agent
claude plugin validate ./plugins/car-agent
```

## Install — GitHub Copilot

The Copilot file is auto-discovered when this repo (or the file itself) is present in the
workspace — no install step. Copy `.github/instructions/car-agent.instructions.md` into your
own project if you just want that one domain; it's self-contained. It applies repo-wide
(`applyTo: "**"`), since it's topic knowledge rather than scoped to specific file types.

## Conventions

- **Car domain** — [`SKILL.md`](./plugins/car-agent/skills/anatomia-coche/SKILL.md): anatomy/
  mechanics explained outside-in (classification → body → wheels/tyres → lighting → engine →
  transmission/brakes → suspension), always with trade-offs, correct Spanish terminology, and
  no invented precise specs.

## License

MIT — see [LICENSE](./LICENSE).
