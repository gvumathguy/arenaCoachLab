# sss-brain

The SSS team brain, copied from
[sssBrain](https://github.com/schroederssoftwaresolutionsllc/sssBrain) (commit `f8ec9db`).
Claude Code loads `standards.md` at the start of every session, and the skills
listed in `manifest.txt` are in `.claude/skills/`.

Edits to `standards.md`, `lessons/`, `templates/` and the brain skills
reach sssBrain and the other SSS projects through the brain-sync skill (or,
when GitHub Actions is on, automatically from `feature/lab-full-build`).
`lessons/INDEX.md` and this README are generated; don't edit them.
