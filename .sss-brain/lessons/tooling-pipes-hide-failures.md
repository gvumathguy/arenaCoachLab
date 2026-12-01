---
title: Run `set -o pipefail` before chaining build, test or commit commands that pipe through tail or grep.
topic: tooling
projects: [arenaCoachLab]
updated: 2026-12-01
---
**Problem:** `npm run build | tail -1 && git commit && git push` committed and pushed code that didn't compile, because the build error was hidden.
**Fix:** Start the command with `set -o pipefail`, or check the step's own exit code before committing, and treat a hidden failure as a failure.
**Why:** A pipeline returns the exit code of its last command, so `tail` or `grep` succeeding hides the build or test failure before it.
**Seen in:** arenaCoachLab, while updating the brain log.
