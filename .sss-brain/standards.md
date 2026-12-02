# SSS team standards (sss-brain)

Schroeder's Software Solutions builds Flutter apps (iOS, Android, web, and
desktop) on Firebase, with RevenueCat for purchases and AdMob for ads.
Older apps started in FlutterFlow; new hand-written apps follow mtgArenaCoach
(see the app-architecture skill). Web-only projects (React, Vite) keep the same
intent; see the `web-*` lessons. A project's own CLAUDE.md overrides this.

## Working approach
- Read the project's CLAUDE.md, docs/ARCHITECTURE.md if present, and the code being changed first.
- Ask first when a wrong guess would be costly; otherwise make a reasonable call and state it.
- Match existing patterns. Make the smallest change that solves the problem.
- Call out new dependencies, public API changes, and file deletions.
- Finish with: what changed, how it was verified (or that it wasn't), and risks.
- Every change, in this order, without asking or waiting between steps: (1) read the lessons for the area (`sss-lessons`); (2) build, with the tester's quick pass (`test-gate`) after each step; (3) `code-review` skill, fix what it finds; (4) commit, push, open the pull request; (5) tester release pass, fix and rerun until PASS; (6) merge it yourself (see Git) and check every commit reached `main`; (7) deploy if the project deploys; (8) brain-sync if brain files changed. Report at the end.

## Growing the team brain
The brain lives in every project: `.sss-brain/` (standards, lessons, templates), the skills in `.sss-brain/manifest.txt` and the agents in `.sss-brain/agents.txt`. Projects pull brain changes: a project is updated only when someone working on it wants it (brain-sync skill, this project only), and the session-start note says when its copy is behind. Never change another project's code, branches or pull requests unless someone working on that project asks.
- Before finishing any change that will be pushed, ask: did this teach something reusable across SSS projects (a pitfall, root cause, fix, pattern, store or Firebase gotcha, better workflow)? Most changes don't; then do nothing.
- If it did, record it without asking: it's part of finishing the change. Use the sss-lessons skill to update the matching lesson or add one under `.sss-brain/lessons/`, put it in the same commit, and mention it in your summary. A user correcting your approach in a way that applies beyond this task counts too.
- A rule every session must follow goes in `.sss-brain/standards.md` (keep it under 9,500 characters); a workflow step goes in that brain skill. Use the brain-update skill for these.
- Never put secrets, keys, customer data, personal information, or large code excerpts in the brain. Don't edit generated files (`lessons/INDEX.md`, `.sss-brain/README.md`).

## FlutterFlow projects
- `lib/flutter_flow/` means the project came from FlutterFlow; its CLAUDE.md says whether it is still synced.
- While synced, each export overwrites generated code (`lib/flutter_flow/`, pages, components, `backend/schema`). Hand-written logic goes in `lib/custom_code/` or `lib/services/`, or the change belongs in FlutterFlow.
- FlutterFlow export commits stay separate from hand-written changes.

## Flutter and Dart
- `flutter analyze` passes with no new issues; code is `dart format`ted; lints from `flutter_lints`.
- Hand-written apps: `lib/core/` (models, services, config, pure logic) and `lib/features/<feature>/` (screens and widgets). Pure logic has no Flutter imports.
- Every backend-facing service is an abstract class with a real implementation and a fake (in-memory/noop), wired in one services container and provided with Provider. Widgets never call Firebase, RevenueCat, or HTTP directly.
- Platform-specific code uses conditional imports (`_io.dart` / `_web.dart` / `_stub.dart`), not `Platform` checks scattered through widgets.
- Data a screen depends on loads before the UI reads it (controller init or `FutureBuilder`), never fire-and-forget from `main`.
- Firebase is initialized with explicit options (`DefaultFirebaseOptions`).
- Use `const` where possible; dispose controllers and subscriptions; never notify listeners during teardown.
- Free text from users or external sources goes through the shared sanitizer before display and before writes.
- Dates and resets use UTC on the server; anything shown to a user uses their local time.

## Dependencies
- Prefer packages already in use. A new package needs a reason and active maintenance.
- Caret versions (`^1.2.3`); pin exactly only to work around a specific break, with a comment saying why.
- After upgrades, run on every platform the app ships before calling it done.

## Firebase backend
- Rules default to deny. Never `if true` on writes or user data. User data lives under `users/{uid}`, owned by that uid.
- Writes are validated: `keys().hasOnly([...])`, types, size limits, `request.time` for timestamps. Entitlements, quotas, and counters are server-only fields.
- Admins come from an allowlist collection, never a client-set flag.
- Rules changes ship with rules tests (emulator) covering allowed and denied cases.
- Cloud Functions are TypeScript (Node 22, v2 API) with unit tests. Secrets (API keys, webhook auth) live in Secret Manager; paid APIs like Claude are called only from functions, with server-side quotas.
- Webhooks verify their auth header. Turn on App Check before a public launch for anything that costs money per call.
- Users can delete their own account and data in-app.

## Keys and secrets
- Never committed: keystores, `key.properties`, `.p8`/`.p12`, service-account JSON, `.env`, release env files. Commit a `.example` template.
- Firebase client config, RevenueCat public SDK keys, and AdMob IDs ship in the app and aren't secret; restrict API keys (Maps, browser keys) to the app in Google Cloud.

## Ads and purchases
- AdMob IDs live in one config class: Google sample IDs in debug, production IDs in release, empty production ID = ads off. iOS ads need an ATT prompt first.
- Purchases go through a subscription service with named entitlements; restore purchases works; entitlement checks fail closed. Paid UI (plans, prices, Remove Ads) is hidden from users who can't buy.

## Builds and releases
- Version is `major.minor.patch+build`; the build number rises for every store upload; bumps are their own commit.
- iOS minimum 15.0, identical in the Podfile, `project.pbxproj`, and `AppFrameworkInfo.plist`.
- Android: current AGP, Gradle, and Kotlin (`compilerOptions`), latest required target SDK, release signing from `key.properties`, no unused permissions.
- CI (GitHub Actions) pins the Flutter version and runs analyze and tests on pull requests; pushes to `main` deploy rules, functions, and hosting. Expensive builds (macOS, Windows, long audits) run on demand.
- Use the release-prep skill before every store submission.

## Testing
- New and changed logic gets tests: models, parsers, services, rules, quotas, entitlement and ad gating, game rules. Every bug fix gets a test that fails without it.
- Tests use the fakes from the services container, real-data fixtures, and no network. They pass in any time zone.
- UI that must work on phones and desktops is tested at several widths. Long audits and perf tests run separately from the main suite.
- Run the tester agent's quick pass (`test-gate` skill) after each build step, and its release pass before any deploy, publish or merge that deploys. When work spans agents (UX, builder, tester), follow the `sss-team` skill.
- FlutterFlow-generated pages don't need tests; custom code does. Report tests as passing only after running them.

## Git and docs
- `main` stays releasable; work on `feature/…`, `fix/…`, or `chore/…` branches.
- One logical change per commit. Message: the area, then what changed in user-visible terms, e.g. "Ladders: both players confirm a manual result before it counts". No vague or repeated messages ("fixing CI/CD").
- Pull requests say what changed, why, and how it was tested on each platform. Run the code-review skill first.
- Claude merges its own pull requests (in the project being worked on and in sssBrain) without waiting for the user, but only after tests, the build and any CI on the pull request pass (and the tester's release pass where a merge deploys). A failing check leaves it open, with the reason in the summary.
- Merge with the plain command on its own, pinned to the head: `gh api -X PUT repos/{owner}/{repo}/pulls/{n}/merge -f merge_method=merge -f sha=<head sha>` (no pipes, `--jq` or `&&`: the permission allowlist matches only that form). Then `git merge-base --is-ancestor <commit> origin/main` for each commit. Never ask the user to merge; if it's refused, say why and what would allow it.
- Keep README (folders, quick start), docs/ARCHITECTURE.md (data model), and the deployment checklist current with the change.

## sss-brain skills
app-architecture, code-review, debugging, write-tests, new-project,
release-prep, sss-lessons, brain-update, brain-sync. Run one with `/<name>` (or
`/sss-brain:<name>` where the brain is installed as a plugin).
