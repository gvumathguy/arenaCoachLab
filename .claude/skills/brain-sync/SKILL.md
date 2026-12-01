---
name: brain-sync
description: Copy the SSS team brain (standards, lessons, brain skills, templates) from sssBrain into every project in projects.txt while GitHub Actions is off. Offer it, without being asked, right after any push that changes brain files (sssBrain's plugins/sss-brain/ or scripts/, or a project's .sss-brain/ or brain skills), when a project has no .sss-brain/ folder, or when the user asks to sync or update the brain.
---

# Brain Sync Skill

## Objective
GitHub Actions is off for the SSS organization, so brain changes don't spread
by themselves. This skill does the sync workflow's job from a Claude session.

## When to offer it
Don't wait to be asked. Right after a push that changes brain files, say:
"This brain change only reaches the other SSS projects when the brain sync
runs. Run it now?" Also offer it when an SSS project has no `.sss-brain/`.
Run it only after the user says yes: it pushes to every project.

## Process
1. **Get sssBrain.** In a cloud session, attach
   `schroederssoftwaresolutionsllc/sssBrain` with push access and clone it.
2. **Bring project edits in.** If the change was made in a project, copy it
   into sssBrain, commit as `Brain: <summary>`, and push to `main`:
   - `.sss-brain/standards.md` → `plugins/sss-brain/rules/standards.md`
   - `.sss-brain/lessons/<lesson>.md` → `plugins/sss-brain/lessons/` (not `INDEX.md` or `.synced`)
   - `.sss-brain/templates/` → `plugins/sss-brain/templates/`
   - `.claude/skills/<skill>/` (listed in `.sss-brain/manifest.txt`) → `plugins/sss-brain/skills/<skill>/`
   If sssBrain's copy changed since the project's last sync (see
   `.sss-brain/README.md` for that commit), merge by hand instead of overwriting.
3. **Attach the projects.** In a cloud session, attach every repo in
   `projects.txt` with push access.
4. **Run the sync** from the sssBrain checkout: `scripts/sync-local.sh`.
   It clones each project on its branch, copies the brain in, and pushes a
   `chore: sync sss-brain <commit> [skip ci]` commit.
5. **Rescued lessons.** If it says lessons were rescued, push sssBrain and run
   the script once more so every project gets them.
6. **Report** each project as pushed, already up to date, or failed (and why).

## Constraints
- Only `.sss-brain/` and `.claude/` change in projects; never project code.
- Never copy secrets into the brain; `scripts/secret-patterns.txt` lists what to look for.
- When GitHub Actions is back on, the sync workflow does this; remove this skill
  and its standards line, and run the workflow once to install the send-back workflow.
