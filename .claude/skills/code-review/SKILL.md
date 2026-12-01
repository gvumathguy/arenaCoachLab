---
name: code-review
description: Review code for security, reliability, maintainability, performance, and testing gaps, including SSS Flutter, Firebase, FlutterFlow, ads, and purchase pitfalls. Use when asked to review code, a branch, or a pull request, or before requesting review.
---

# Code Review Skill

## Objective
Review existing code and identify improvements
without unnecessarily rewriting working functionality.

## Review Process

1. Understand the purpose of the code.
2. Examine the existing architecture and conventions.
3. Identify potential security vulnerabilities.
4. Check error handling and input validation.
5. Look for duplicated or unnecessarily complex code.
6. Identify performance concerns.
7. Evaluate existing test coverage.
8. Check the SSS-specific items below.
9. Recommend improvements.

## SSS-specific checks
- **Firestore/Storage rules:** any `if true` on writes or user data, or
  user-owned data protected only by `request.auth != null`, is Critical.
  Writes without `keys().hasOnly`, type, or size checks, or clients able to
  set entitlements, quotas, counters, or admin status, are High. Rules
  changes without rules tests are Medium.
- **Keys:** server or paid API keys in client code, or committed keystores,
  `key.properties`, `.p8`, service-account JSON, or `.env`, are Critical.
- **Cloud Functions:** paid calls without a server-side quota; webhooks that
  don't check their auth header; secrets read from code or env files instead
  of Secret Manager; user text reaching a model or another user unsanitized.
- **Architecture:** widgets calling Firebase, RevenueCat, or HTTP directly
  instead of a service; a new service without a fake; `Platform` checks
  scattered through widgets instead of conditional imports; Flutter imports in
  pure logic.
- **Time:** server resets or comparisons in local time; tests that depend on
  the machine's time zone or the real clock.
- **Docs:** new collections, functions, or secrets not reflected in
  `docs/ARCHITECTURE.md` or the deployment checklist.
- **Ads:** Google sample AdMob IDs reachable in release builds; ads shown on
  iOS without an ATT prompt; "Remove Ads" offered when no ads are served.
- **Purchases:** SDK calls outside the subscription service; missing restore;
  entitlement checks that fail open.
- **FlutterFlow:** hand-written logic placed in generated files of a project
  still synced with FlutterFlow (it will be overwritten).
- **Flutter:** controllers or stream subscriptions not disposed; data loaded
  fire-and-forget and read before it arrives; `setState` after `dispose`;
  missing `const`; work done in `build`.
- **Builds:** iOS minimum version mismatched between Podfile, `project.pbxproj`,
  and `AppFrameworkInfo.plist`; new permissions without usage strings; unused
  permissions.
- **Web/React:** refs or state written during render; effects without
  cleanup; components reading fixtures or calling `fetch` instead of a service;
  per-item CSS variables that reuse a global token name; motion that ignores
  `prefers-reduced-motion`; `localStorage` calls without try/catch.
- **Commits:** version bumps mixed with feature changes; vague or repeated
  commit messages.

## Output Format

Organize findings by severity:

- Critical: Security vulnerabilities or major failures.
- High: Significant bugs or reliability concerns.
- Medium: Maintainability and performance issues.
- Low: Minor improvements and style concerns.

For each finding:
- Identify the relevant file and line when possible.
- Explain the issue.
- Describe the potential impact.
- Recommend a specific solution.

## Constraints

- Do not modify code unless explicitly requested.
- Do not invent vulnerabilities or test results.
- Follow the project's existing coding conventions.
- Prioritize actionable recommendations.
