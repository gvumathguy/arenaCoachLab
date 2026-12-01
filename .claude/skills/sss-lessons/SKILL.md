---
name: sss-lessons
description: Lessons learned across SSS projects - Firebase rules and functions, App Store and Play submissions and rejections, iOS and Android build config, AdMob, RevenueCat, Flutter state and startup, tests, CI/CD, web hosting, React/Vite web apps and landing pages, FlutterFlow exports. Use before working in any of these areas, when debugging, and before pushing a change that taught something reusable, to record the lesson for the team.
---

# SSS Lessons Skill

## Objective
Reuse what earlier SSS work already learned, and record new lessons so every
project benefits from them.

## Where lessons live
The brain's `lessons/` folder: `.sss-brain/lessons/` in an SSS project,
or `plugins/sss-brain/lessons/` in sssBrain. In a project, `INDEX.md` there lists
every lesson by topic; it is generated, so never edit it. Where there is no
`INDEX.md`, list the folder: file names start with the topic.

## Using lessons
1. Read `INDEX.md` and open the lessons whose topic or title matches the task.
2. Apply them. If a lesson turns out to be wrong or outdated, fix it (below).

## Recording a lesson
Do this before the push, when a change taught something that applies beyond
this one task. Most changes teach nothing new; then skip it.

1. **Check for an existing lesson** in `INDEX.md`. If one covers it, update
   that file (sharpen it, add the project, change `updated`) instead of adding another.
2. **Otherwise add** `lessons/<topic>-<short-slug>.md` (lowercase, hyphens), using
   the format below. One lesson per file, under about 1,500 characters.
3. **Include it in the same push** as the change. Then offer to run the brain-sync
   skill, which sends it to sssBrain; other projects get it when someone working
   on them updates their brain.
4. **Promote it if it's a rule.** If every session must follow it, also add
   one line to the standards with the brain-update skill.

## Format
```
---
title: <one sentence: the lesson itself>
topic: <firebase | ios-build | android-build | store-release | ads | purchases | flutter | testing | ci-cd | web | flutterflow | tooling | other>
projects: [<repo>, ...]
updated: <YYYY-MM-DD>
---
**Problem:** what went wrong or was slow, in one or two sentences.
**Fix:** what to do instead. Concrete: file names, settings, commands.
**Why:** the root cause, so it can be recognized next time.
**Seen in:** repo and file or commit (no secrets).
```

## Constraints
- Never include secrets, keys, tokens, customer data, personal information,
  or more than a few lines of code.
- Write lessons for any SSS project, not only the one you're in.
- Don't edit `INDEX.md` or rename other lessons' files.
