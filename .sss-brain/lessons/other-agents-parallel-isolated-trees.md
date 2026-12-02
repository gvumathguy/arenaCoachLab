---
title: Agents that write files in parallel need isolated trees; give each its own git worktree and branch, or have it hand its writes back.
topic: other
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** The first delegation-first draft let builders, the investigator and notebook writes all land in one working tree while several agents ran at once. A proactive failing test would have turned the coordinator's test gate red, half-done edits could have been swept into a feature commit, and two agents could edit the same notebook.
**Fix:** Every agent that writes files works in its own worktree and branch (`git worktree add ../<repo>-<topic> -b feature/<topic> <base>`; investigators on `investigate/<topic>`), or puts its writes in its report (`Notebook update:`) for the coordinator to write once. Investigators mark confirmed bugs as known failures (`it.fails`, skip with a comment) so their branch stays green; a failing test reaches `main` only with its fix. Proactive output ships in its own docs-only pull request.
**Why:** The coordinator's tree is what the test gate, deploys and commits read; anything an agent leaves there becomes part of the next check or commit.
**Seen in:** sssBrain `brain/delegation-workflow` review, 2026-12-02 (the reviewer agent).
