---
name: write-tests
description: Add or improve tests in an SSS Flutter app or its Cloud Functions and Firestore rules. Use when asked to write tests, increase coverage, add a regression test for a bug, or test rules or functions.
---

# Write Tests Skill

## Objective
Add tests that catch real regressions, following the patterns in mtgArenaCoach.
Older SSS projects often have only Flutter's default widget test, so start
where a bug would hurt most.

## Process

1. **Find the existing setup:** `test/` layout, the helper that builds app
   services on fakes (e.g. `test/helpers/test_services.dart`), fixtures, and
   how CI runs the suite. Replace a leftover default counter test.
2. **Pick targets by risk:**
   - Pure logic: parsers, analysis, models and serialization, game rules.
   - Services: entitlement and ad gating, quotas, sync and merge, account deletion.
   - Widgets and pages: behavior at the widths the app ships (e.g. 390, 820,
     1440, 3440 wide); taps land on the right destination.
   - Firestore rules: allowed and denied cases, server-only fields, a realistic
     full-size document.
   - Cloud Functions: handlers with fake Firestore and fake external APIs.
   - Skip FlutterFlow-generated pages.
3. **Use the right tools:**
   - Dart: `flutter_test`, the app's fake services, `fake_cloud_firestore`,
     `mocktail`, `http/testing.dart` `MockClient`, `fake_async` for timers.
   - Fixtures: real data saved under `test/fixtures/`, with a script that
     regenerates them when the format changes.
   - Functions: `vitest` in `functions/test/unit`; rules with
     `@firebase/rules-unit-testing` in `functions/test/rules`, run through the
     Firestore emulator.
   - Adding a test package to a project that doesn't use it yet needs the user's OK.
4. **Write the tests.** One behavior per test, named as a sentence about the
   behavior. Cover empty, null, boundary, and invalid inputs.
5. **Make them hold everywhere.** No network. Use fixed UTC dates away from
   daylight-saving changes; the suite must pass in any time zone. Use fake
   time instead of real waits.
6. **Keep the main suite fast.** Long audits and timing/perf tests go in
   their own files, skipped or run separately in CI.
7. **Run them** (`flutter test`, `npm test`, `npm run test:rules:emulator`). For a
   regression test, confirm it fails without the fix.
8. **Report** what is now covered and the riskiest areas still untested.

## Constraints
- If testing needs production code changes (e.g. extracting a service
  interface), say so first.
- Prefer asserting behavior over asserting that a mock was called.
- Never report tests as passing without running them.
