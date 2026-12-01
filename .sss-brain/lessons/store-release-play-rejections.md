---
title: Before a Play submission, check the privacy-policy link, unused permissions, in-app account deletion and google-services.json.
topic: store-release
projects: [smashStack, peoplesMarket, pantryEssentials]
updated: 2026-11-24
---
**Problem:** Play rejected builds for an invalid privacy-policy link, an unused CAMERA permission, missing in-app account deletion, and broken Google sign-in.
**Fix:** Use the release-prep skill: verify the policy URL loads, remove unused permissions, ship account deletion, and download a current google-services.json with the release SHA fingerprints.
**Why:** Play policy checks are automated and strict; stale config breaks sign-in only in release builds.
**Seen in:** Play Console rejection history.
