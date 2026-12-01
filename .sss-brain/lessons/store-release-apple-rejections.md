---
title: Before an App Store submission, check export compliance, EULA and privacy links, usage strings and the ATT prompt.
topic: store-release
projects: [tankMason, smashStack, peoplesMarket]
updated: 2026-11-24
---
**Problem:** Apple rejected builds for export compliance, missing EULA or privacy-policy links, location usage strings, and ATT.
**Fix:** Use the release-prep skill. Set ITSAppUsesNonExemptEncryption, link the EULA and privacy policy in the app and listing, give every permission a specific usage string, and show ATT before ads.
**Why:** Review checks metadata and Info.plist as strictly as the binary.
**Seen in:** App Store rejection history.
