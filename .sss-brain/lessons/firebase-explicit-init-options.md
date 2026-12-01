---
title: Initialize Firebase with explicit DefaultFirebaseOptions.
topic: firebase
projects: [all Flutter projects]
updated: 2026-11-24
---
**Problem:** Firebase failed to initialize on some platforms after Flutter upgrades.
**Fix:** Run flutterfire configure and call Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform).
**Why:** Implicit native config is not found consistently on every platform, especially web and desktop.
**Seen in:** Recurring after Flutter upgrades.
