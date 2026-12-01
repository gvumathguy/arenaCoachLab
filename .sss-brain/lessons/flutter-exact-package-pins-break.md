---
title: Avoid exact package pins; they broke dependency resolution after SDK upgrades.
topic: flutter
projects: [FlutterFlow exports]
updated: 2026-11-24
---
**Problem:** Exact pins (font_awesome_flutter, page_transition) failed to resolve after a Flutter SDK upgrade.
**Fix:** Use caret versions; pin exactly only to work around a known break, with a comment saying why.
**Why:** An exact pin can't move when the SDK's own constraints move.
**Seen in:** FlutterFlow-exported pubspecs.
