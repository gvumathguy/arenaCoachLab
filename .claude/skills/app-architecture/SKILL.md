---
name: app-architecture
description: How SSS structures hand-written Flutter apps and their Firebase backends (services container, fakes, features, config flags, Cloud Functions, Firestore rules), modeled on mtgArenaCoach. Use when adding or restructuring a feature, screen, service, Cloud Function, Firestore collection, or config flag in a non-FlutterFlow SSS app.
---

# App Architecture Skill

## Objective
Build new code the way mtgArenaCoach is built, so every hand-written SSS app
is testable, runs offline with fakes, and has a backend that enforces its own
rules. Follow the project's existing structure where it already differs.

## Repository layout
```
app/          Flutter app (all platforms), tests, fastlane lanes, tool/ scripts
functions/    Cloud Functions (TypeScript), test/unit and test/rules
store/        store listings, privacy policy, terms, subscriptions, release scripts
docs/         ARCHITECTURE.md (data model), DEPLOYMENT_CHECKLIST.md, TUTORIAL.md
assets/       source/ (master art) and generated/ (icons, screenshots)
.github/workflows/  ci.yml (PRs), deploy.yml (push to main), audit.yml (on demand)
firebase.json, firestore.rules, firestore.indexes.json
```
Small single-app repos can keep the Flutter app at the root; keep the rest.

## Inside the Flutter app
```
lib/main.dart          ensureInitialized → createAppServices() → error reporting → runApp
lib/bootstrap.dart     builds AppServices: Firebase, emulators, or fakes from AppConfig
lib/app.dart           MaterialApp, router, theme
lib/core/
  config/app_config.dart   compile-time flags (bool/String.fromEnvironment)
  models/                  immutable data classes with fromJson/toJson
  services/                abstract services + implementations + app_services.dart
  <domain>/                pure logic (parsers, analysis); no Flutter imports
  theme/, widgets/         shared look and shared widgets
lib/features/<feature>/  pages, sheets, and widgets for one area of the app
```

## Web apps (React)
Same shape, translated: `src/core/` (models, pure logic with no React imports),
`src/core/services/` (an interface + a fake per service, built in one
`createServices()`), `src/features/<feature>/`. Provide services through React
context; components read them with a `useServices()` hook, never fixtures or
`fetch` directly. Live data uses `useSyncExternalStore(service.subscribe, ...)`;
actions return promises. Static hosting: lesson `web-static-hosting-routes`.

## Adding a service
1. Define an abstract class in `lib/core/services/<name>.dart` describing what
   the UI needs (streams for live data, futures for actions).
2. Implement it twice: the real one (e.g. `Firestore…`, `RevenueCat…`) and a
   fake (`InMemory…`, `Fake…`, or `Noop…` for platforms without the SDK).
3. Add it to `AppServices` and build it in `bootstrap.dart` (real) and in the
   test helper that builds services on fakes.
4. Widgets read it with Provider (`context.read`/`watch`). Widgets never call
   Firebase, RevenueCat, or HTTP directly.
5. Platform differences go in conditional-import files
   (`foo.dart` exporting `foo_io.dart` / `foo_web.dart` / `foo_stub.dart`).

## Config flags
- Build-time switches use `--dart-define`, read once in `AppConfig`:
  `USE_FAKE_BACKEND` (offline demo, no Firebase), `USE_EMULATORS`, region,
  public keys, purchase URLs, feature flags.
- Values that differ per release live in a release env file outside the repo,
  passed to the build scripts.

## Adding a Firestore collection
1. Document it in `docs/ARCHITECTURE.md` (path, fields, who writes it).
2. Prefer `users/{uid}/…` for user data. Decide which fields are server-only.
3. Write the rule: owner check, `keys().hasOnly([...])`, types, size caps,
   `request.time` for timestamps; server-only fields untouchable by clients.
   Keep rules within the per-request evaluation limits (fewer `get()` calls).
4. Add rules tests in `functions/test/rules` for allowed and denied writes,
   including a realistic full-size document.
5. Add indexes to `firestore.indexes.json` if queries need them.

## Adding a Cloud Function
1. Put the handler in its own module in `functions/src/`, exported from `index.ts`;
   document its secrets at the top of `index.ts`.
2. Callable functions check `request.auth`; HTTP webhooks check their auth header
   and return 401/503 instead of throwing.
3. Secrets come from Secret Manager. A missing or `not-set` secret switches the
   feature off cleanly (e.g. "coming soon") instead of failing the deploy.
4. Anything that costs money per call (Claude, email) has a server-side quota
   with resets in UTC, and refunds the quota when the call fails.
5. User text is sanitized with the same rules as the app (`safety.ts` mirrors
   `core/safety/sanitize.dart`).
6. Unit-test the handler with vitest.

## Errors and monitoring
- Release builds replace the grey error box with a readable message and report
  the error (telemetry / Crashlytics), so broken widgets are visible and reportable.

## Constraints
- Don't introduce a different state-management or DI approach in an existing app.
- New collections, functions, and secrets always update `docs/ARCHITECTURE.md`
  and, if they need console setup, the deployment checklist.
