---
title: When Claude merges its own pull request through the API, pin the head commit (`sha`) so commits pushed late aren't left out.
topic: tooling
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** Two commits were pushed to a pull request's branch, the branch on GitHub showed them, but the pull request's `head.sha` still pointed at the first commit. `PUT /pulls/{n}/merge` merged that stale head, the PR closed as merged, and the later commits never reached `main` (nor the build published from it).
**Fix:** Merge with `-f sha=$(git rev-parse HEAD)`: GitHub refuses the merge unless the PR head is exactly that commit. After merging, check with `git merge-base --is-ancestor <commit> origin/main` for each commit you meant to ship. If a merge already left commits out, open a new PR from the same branch.
**Also:** pinning didn't stop it once: `PUT …/merge -f sha=<new head>` returned merged while the PR's own `head.sha` still showed the older commit, and GitHub merged the older one (arenaCoachLab #54, fixed by #55). So before merging, read `gh api repos/{owner}/{repo}/pulls/{n} --jq .head.sha` and merge only when it equals your local `git rev-parse HEAD` (re-read until it does); after merging, check every commit with `git merge-base --is-ancestor`.
**Why:** The pull request's head is updated asynchronously after a push; a merge called soon after can act on the old head. The merge API takes whatever head it has unless `sha` is given.
**Seen in:** arenaCoachLab #7 (fixed by #8).
