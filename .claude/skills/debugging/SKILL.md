---
name: debugging
description: Find the root cause of a bug, crash, or unexpected behavior before fixing it. Use when something is broken, erroring, or behaving differently than expected.
---

# Debugging Skill

## Objective
Find and fix the actual cause of a problem, not just its symptom.

## Process

1. **Reproduce it.** Get exact steps, inputs, and the full error or stack trace.
   If it can't be reproduced, gather logs and narrow down when it happens.
2. **Read the evidence.** Start from the top of the stack trace or the first
   error in the logs, not the last.
3. **Form a hypothesis.** State what you think is wrong and why.
4. **Test the hypothesis.** Add logging, use a debugger, or write a failing
   test. Change one thing at a time.
5. **Narrow it down.** If stuck, bisect: comment out code, use `git bisect`,
   or compare against a working version.
6. **Fix the root cause.** Make the smallest change that fixes it.
7. **Prove it.** Add a regression test that fails without the fix.
8. **Check for siblings.** Look for the same mistake elsewhere in the code.

## Build and CI failures
Past SSS build fixes often took a dozen trial-and-error commits. Instead:
- Get the full build log and find the *first* error, not the last.
- Change one thing per attempt and say what result would confirm it.
- Don't bump the version or re-run CI just to see if it passes again.

## Known SSS causes to check first
- **iOS build or App Store validation fails:** iOS minimum differs between the
  Podfile, `project.pbxproj`, and `AppFrameworkInfo.plist`; stale pods
  (`cd ios && pod deintegrate && pod install --repo-update`).
- **Android build fails after a Flutter upgrade:** AGP, Gradle wrapper, or
  Kotlin below the Flutter Gradle plugin minimum; `kotlinOptions` needs
  migrating to `compilerOptions`; a package pin forcing an old Kotlin.
- **Google sign-in returns to the login screen with no error:** outdated
  `google-services.json` missing the OAuth client for the signing
  certificate in use (especially the Play App Signing key).
- **Firebase fails on start or uses the wrong app:** initialization without
  explicit options.
- **Data missing on first load, fine after navigating:** data loaded
  fire-and-forget from `main` or another screen and read before it arrived.
- **pub can't resolve after an SDK upgrade:** exact pins where carets are
  needed (font_awesome_flutter, page_transition have done this before).
- **"Test Ad" in production or no ads at all:** sample vs production AdMob IDs,
  or an empty production ID turning ads off.
- **Permission denied from Firestore:** rules not deployed, the rule checks
  a different field than the code writes, a write includes a key outside
  `hasOnly`, or a large document exceeds the rules' per-request evaluation
  limit (too many checks or `get()` calls).
- **Web users still see an old build after a deploy:** HTML/JS caching
  headers in `firebase.json` hosting config.
- **"Cannot modify unmodifiable map/list":** editing a value that came from a
  read-only source (e.g. the browser's URL query); copy before editing.
- **Test passes locally but fails in CI or another time zone:** local-time
  dates or a date near a daylight-saving change; use fixed UTC dates.
- **"setState/notifyListeners called during dispose" or a frame error on
  closing a page:** listeners notified during teardown; defer to after the frame.

## Output
- What the bug was and its root cause.
- The fix and why it works.
- How it was verified.
- Any related risks or similar issues found.

## Constraints
- Don't guess-and-patch; confirm the cause first.
- Don't suppress errors to make symptoms go away.
- Remove temporary debug logging before finishing.
