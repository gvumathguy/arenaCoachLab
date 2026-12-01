---
name: brain-update
description: Add or change a team standard, brain skill, or template in sss-brain so every SSS project's Claude Code follows it. Use when a change or a user correction produces a rule every session should follow, when the user asks to update the brain or team standards, or to promote a lesson into a standard.
---

# Brain Update Skill

## Objective
Turn a lesson or correction into a clear team standard or skill step that
reaches the team. Once it is merged in sssBrain, each project gets it when
someone working on that project updates its brain (decision 0004).

For a lesson (something learned, looked up when relevant), use the
sss-lessons skill instead. Use this skill for rules every session must
follow and for changes to brain skills or templates.

## Where to edit
- **In an SSS project** (it has `.sss-brain/`): edit the brain's files
  right there. After the push, the brain-sync skill sends it to sssBrain;
  other projects pick it up when someone working on them updates.
  - Rule every session follows → `.sss-brain/standards.md`, in the matching section.
  - Step in a workflow → that brain skill's `.claude/skills/<skill>/SKILL.md`
    (brain skills are listed in `.sss-brain/manifest.txt`).
  - New brain skill → `.claude/skills/<name>/SKILL.md` (copy
    `.sss-brain/templates/SKILL.md`) and add `<name>` to `manifest.txt`.
  - Starter file → `.sss-brain/templates/`.
- **In sssBrain itself:** edit `plugins/sss-brain/` (`rules/standards.md`,
  `skills/`, `templates/`) and push to `main`.

## Process
1. **Confirm the lesson.** Restate it in one sentence; confirm with the user if
   there is any doubt about what they meant or how widely it applies.
2. **Check for conflicts and duplicates.** Read the target file. If it's
   already covered, sharpen the existing line instead of adding another. If it
   contradicts an existing rule, show the user both and ask which wins.
3. **Write it.** One line where possible, as a plain statement of how the team
   works, with a short example if it prevents misreading. Keep the file's style.
4. **Check the size limit.** `standards.md` must stay under 9,500 characters
   (Claude Code cuts session-start context at 10,000). If it would go over,
   move situational detail into a skill or lesson and keep a one-line pointer.
5. **Commit it with the change that taught it**, or on its own as
   `Brain: <short summary>`. Push as the project normally does.
6. **Report.** Show the user the line that was added or changed. Offer to run the
   brain-sync skill now so it reaches sssBrain; other projects pick it up when
   someone working on them updates. Apply it yourself for the rest of
   this session.

## Constraints
- Never add secrets, keys, customer data, or personal information. Changes
  that look like credentials are refused and not sent.
- Don't rewrite or reorganize unrelated standards.
- Don't rename brain skill folders, and don't edit generated files
  (`.sss-brain/README.md`, `lessons/INDEX.md`).
- If two projects change the same line at once, the first one wins and the
  other is saved to sssBrain's `knowledge/inbox/` for a person to merge.
