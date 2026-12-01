---
name: new-project
description: Set up a new SSS Flutter app repository (FlutterFlow export or hand-written) with team standards, the sss-brain settings, Firebase, signing, ads config, and docs. Use when starting a new project or app.
---

# New Project Skill

## Objective
Start every SSS app with the foundation earlier projects had to retrofit
after store rejections and CI failures.

## Templates
The templates are in the brain's `templates/` folder: `.sss-brain/templates/`
in an SSS project, or `plugins/sss-brain/templates/` in sssBrain.

## Process

1. **Confirm the basics.** App name, bundle/package ID
   (`com.schroederssoftwaresolutions.<app>`, or the app's own domain such as
   `com.mtgarenacoach.app`), platforms, whether it starts in
   FlutterFlow, and whether it uses Firebase, RevenueCat, and AdMob.
   A web-only app (React, Vite) skips the Flutter, mobile-platform, ads and
   store steps (4, 6, 7's mobile lanes, 9); follow app-architecture's "Web apps"
   section and the `web-*` lessons, and keep steps 3, 8 and 10.
2. **Create the code.** Export from FlutterFlow, or for a hand-written app use
   the app-architecture skill's layout (the mtgArenaCoach model): `app/`,
   `functions/`, `store/`, `docs/`, `lib/core/` + `lib/features/`, an
   `AppServices` container with fakes, and `USE_FAKE_BACKEND` /
   `USE_EMULATORS` flags.
3. **Add team files** from the templates folder:
   - Brain: add the repo and its default branch to `projects.txt` in sssBrain
     and push, then run the brain-sync skill for this project, which copies the brain in
     (standards hook, skills, lessons, and the workflow that sends lessons back).
     Until then, `claude-settings.json` → `.claude/settings.json` loads it as a plugin.
     A personal or test repo that should not send brain edits back can run
     `scripts/sync-brain.sh` once without being listed, then delete
     `.github/workflows/sss-brain-forward.yml` and send brain fixes by pull request.
   - `CLAUDE.md` → fill in the stack, commands, and whether the project stays
     synced with FlutterFlow.
   - `gitignore` → merge into `.gitignore`.
   - `PULL_REQUEST.md` → `.github/pull_request_template.md`.
4. **Platform baseline:**
   - iOS minimum 15.0 in the Podfile, `project.pbxproj`, and `AppFrameworkInfo.plist`.
   - Android: current AGP, Gradle, and Kotlin; release signing from
     `android/key.properties`; commit `android/key.properties.example`, never the real file.
   - Only the permissions the app needs, each with an iOS usage string.
5. **Firebase:** configure with `flutterfire configure`, initialize with
   explicit options, and start Firestore/Storage rules at deny-all, opening
   only owner-checked paths. Include an account-deletion path.
6. **Ads and purchases (if used):** one AdMob config class with debug sample
   IDs and release production IDs (empty = ads off); ATT prompt on iOS before
   ads; a `SubscriptionService` around RevenueCat with a named entitlement and
   restore purchases.
7. **CI/CD:** GitHub Actions with the Flutter version pinned: `ci.yml` on pull
   requests (analyze, tests, functions build/test, rules tests, web build) and
   `deploy.yml` on push to `main` (rules, indexes, functions, hosting) using a
   deploy service account stored as a GitHub secret. macOS/Windows builds and
   long audits on demand only. fastlane lanes for TestFlight and Play internal.
8. **Docs:** README (folder table, quick start including offline and emulator
   runs), `docs/ARCHITECTURE.md` (data model, who writes what),
   `docs/DEPLOYMENT_CHECKLIST.md` (console and account steps), and store copy,
   privacy policy, and terms from one source in `store/`.
9. **Privacy:** add the app to the privacy policy on the SSS website before
   the first store submission.
10. **Tests and git:** one real passing test, then initialize git on `main`
   with the first commit. Record the stack decisions with `DECISION.md`.

## Constraints
- Don't add packages beyond what the app needs.
- Never commit keystores, `key.properties`, service-account files, or `.env`.
