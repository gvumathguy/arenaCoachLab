---
title: Keep the iOS minimum version (15.0) identical in the Podfile, project.pbxproj and AppFrameworkInfo.plist.
topic: ios-build
projects: [tankMason, smashStack]
updated: 2026-11-24
---
**Problem:** App Store validation failed repeatedly.
**Fix:** Set 15.0 in all three places and check them together whenever any one changes.
**Why:** Each file sets the deployment target separately; a mismatch passes local builds but fails upload validation.
**Seen in:** tankMason and smashStack release history.
