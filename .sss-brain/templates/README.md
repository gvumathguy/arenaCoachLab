# Development Templates

Starter files to copy into projects. Replace anything in `<angle brackets>`.

| Template | Copy to | Purpose |
| --- | --- | --- |
| [claude-settings.json](claude-settings.json) | `.claude/settings.json` | Turns the sss-brain plugin on for everyone who opens the project |
| [CLAUDE.md](CLAUDE.md) | Project root | Project-specific instructions for Claude |
| [gitignore](gitignore) | `.gitignore` | Common ignores; merge with your stack's |
| [PULL_REQUEST.md](PULL_REQUEST.md) | `.github/pull_request_template.md` | PR description |
| [DECISION.md](DECISION.md) | `knowledge/decisions/` or the project's `docs/decisions/` | Architecture decision record |
| [SKILL.md](SKILL.md) | `plugins/sss-brain/skills/<name>/SKILL.md` in sssBrain | Starting point for a new skill |

If the project already has a `.claude/settings.json`, merge the
`extraKnownMarketplaces` and `enabledPlugins` entries into it instead of
replacing the file.
