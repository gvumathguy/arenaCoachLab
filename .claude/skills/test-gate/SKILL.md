---
name: test-gate
description: Check a change before the work goes on or ships - a quick pass after each build step (changed area's tests, typecheck or analyzer, known-failure checks) and a release pass before any deploy, publish or merge that deploys (full suite, production build, phone widths, console errors, store or design gates). Used by the tester agent; run it yourself when no agent is available.
---

# Test Gate Skill

## Objective
Catch what broke before anything builds on it, and again before it reaches
users. Every check reports the command and its output; "looks fine" is not a
result. The known failures come from the brain's lessons, so the gate gets
stronger every time something breaks anywhere.

## Rules
- Read-only: run tests and checks, never edit code or tests to make them pass.
- Run with `set -o pipefail`, and judge a step by its own exit code
  (`lessons/tooling-pipes-hide-failures.md`).
- A check that can't run (missing SDK, tool or credential) is reported as
  BLOCKED with what's missing, never as passed.

## Quick pass (after each build step, a few minutes)
1. **What changed:** `git diff --name-only <base>` (or the files the builder
   reported). Map them to their area: feature folder, service, rules, functions.
2. **That area's tests:** the matching test files (Vitest:
   `npx vitest run <paths>`; Flutter: `flutter test <paths>`), then the
   typecheck or analyzer (`npx tsc -b` / `flutter analyze`).
3. **Known failures for that area** (table below): run each matching check.
4. **Full suite** if the change touched shared code (models, services, tokens,
   routing, rules) or the step was the last of a feature.

## Release pass (before any deploy, publish, or merge that deploys)
1. Full test suite and the production build, from a clean state.
2. Every known failure for the stack, not only the changed area.
3. **Web:**
   - `node .claude/skills/test-gate/scripts/web-check.mjs <dist> --routes-file <routes.txt>`
     checks every route at 320 and 390px for sideways overflow and console errors.
   - Keep the routes file in the project (for example `scripts/routes.txt`), so new pages get added to it.
   - When there's a marketing or landing page: the taste-skill gate (`lessons/web-landing-pages-taste-skill.md`).
   - Reduced motion: the app honors `prefers-reduced-motion`.
4. **Flutter** (no SDK in cloud sessions by default, on purpose: sessions that
   never touch Flutter stay fast):
   - **CI first.** Flutter repos run `flutter analyze` and `flutter test` on
     every pull request (`.sss-brain/templates/flutter-ci.yml`; mtgArenaCoach has
     its own `ci.yml`). Push the branch, open the pull request, then read the
     result: `.claude/skills/test-gate/scripts/ci-checks.sh <owner/repo> <sha>`
     (PASS / FAIL / PENDING / NONE). A repo with no Flutter CI is a finding:
     add the template.
   - **In-session, only when needed** (a quick loop on a failing test):
     `eval "$(.claude/skills/test-gate/scripts/flutter-on-demand.sh)"` installs
     the version pinned in the repo's CI (about 45 s once per container), then
     `flutter analyze` / `flutter test <path>`.
   - Before any store upload: the `release-prep` checklist.
5. **Firebase:** rules tests in the emulator with real-size documents; functions unit tests.

## Known failures (check these; the lesson says why)
| Area | Check | Lesson |
|---|---|---|
| Any shell step | `set -o pipefail`; exit codes read per step | `tooling-pipes-hide-failures.md` |
| Tests with dates | fixed clock, UTC dates, passes in another `TZ` | `testing-dates-in-utc.md` |
| Test runner | the suite's own exit code is 0, not only "N passed"; no stray `*.test.*` scripts | `testing-selftests-outside-runner-globs.md` |
| Web layout | web-check at 320/390; hidden tables wrapped in a hidden div | `web-hidden-table-stretches-page.md` |
| Web CSS | new class names grepped first; pages sharing names screenshotted | `web-css-class-names-collide.md` |
| Web color | every new text color measured in both themes on each surface it sits on (4.5:1 small text) | `web-contrast-both-themes-both-surfaces.md` |
| Vitest config | a test that reads CSS isn't vacuous: with `css: false`, `?raw` CSS imports are empty | `testing-vitest-css-raw-empty.md` |
| Web hosting | hash routes, relative assets, storage in try/catch | `web-static-hosting-routes.md`, `web-hosting-cache-headers.md` |
| React | no ref or state writes during render; effects clean up; services through the container | `web-react-service-container.md` |
| Landing pages | taste-skill gate PASS | `web-landing-pages-taste-skill.md` |
| Flutter startup | data loaded before screens read it; explicit Firebase options | `flutter-load-data-before-screens.md`, `firebase-explicit-init-options.md` |
| Flutter code | copied query maps; no exact package pins | `flutter-read-only-query-map.md`, `flutter-exact-package-pins-break.md` |
| Firestore rules | evaluation limit with real-size documents | `firebase-rules-evaluation-limit.md` |
| Builds | iOS minimum version everywhere; AGP/Gradle/Kotlin together | `ios-build-minimum-version-everywhere.md`, `android-build-toolchain-with-flutter-upgrade.md` |
| Store uploads | Apple and Play rejection checklists | `store-release-apple-rejections.md`, `store-release-play-rejections.md` |

Lessons live in `.sss-brain/lessons/` (index: `INDEX.md`). When a lesson is
added, check whether it belongs in this table; a failure seen twice always does.

## Report
```
Test gate: <quick|release> pass on <what> — PASS | FAIL | BLOCKED
- [PASS] <check>: `<command>` → <one-line result>
- [FAIL] <check>: `<command>` → <what broke, where, how to reproduce>
         known: <lesson file> | new: <drafted lesson title, one line>
- [BLOCKED] <check>: <what's missing>
Next: <what the builder should fix first>
```
For a **new** failure (no matching lesson), include a drafted lesson in the
`sss-lessons` format (title, topic, Problem, Fix, Why, Seen in). The coordinator
writes it to `.sss-brain/lessons/`; don't write files yourself.
