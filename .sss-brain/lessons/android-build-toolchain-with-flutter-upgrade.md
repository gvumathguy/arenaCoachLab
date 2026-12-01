---
title: Upgrade AGP, Gradle and Kotlin together with every Flutter upgrade.
topic: android-build
projects: [all Flutter projects]
updated: 2026-11-24
---
**Problem:** Android builds broke after Flutter upgrades.
**Fix:** After upgrading Flutter, raise AGP, the Gradle wrapper and Kotlin to the versions the Flutter Gradle plugin requires; use compilerOptions for Kotlin.
**Why:** Flutter's Gradle plugin raises its minimum toolchain versions over time.
**Seen in:** Recurring across SSS apps.
