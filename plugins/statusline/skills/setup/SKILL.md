---
description: Install, update or remove the statusline plugin's two-line powerline status line in Claude Code's user settings. Use for "set up the status line", "install the statusline", "update my status line", "remove the statusline plugin's status line".
disable-model-invocation: true
---

# Set up the status line: $ARGUMENTS

Install the plugin's status line by running its installer. `$ARGUMENTS` may be empty (install or
update), `--force` (replace a status line something else configured) or `--uninstall`.

## Steps

1. **Run the installer** with Node, passing `$ARGUMENTS` through unchanged:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/install.js" $ARGUMENTS
   ```
   It copies `statusline.js` into the Claude config directory (`$CLAUDE_CONFIG_DIR` or `~/.claude`)
   and sets `statusLine` in that directory's `settings.json`, backing the old file up first. It
   touches no other setting.
2. **Read the exit code:**
   - `0` — done. Say what was installed, updated or removed.
   - `2` — another status line is configured and nothing was written. Show the user the command it
     printed and ask whether to replace it. Re-run with `--force` only after they say yes.
   - `1` — error, nothing written (for example `settings.json` isn't valid JSON). Report the message.
3. **Mention the font** after a successful install: the icons need a Nerd Font (for example
   CaskaydiaCove Nerd Font) selected in the terminal. Without one they render as boxes.

The status line appears on the next refresh; no restart is needed. If the `node` command is
missing, stop and tell the user the status line needs Node 18 or later on `PATH`.
