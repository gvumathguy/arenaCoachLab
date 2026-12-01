---
title: In a Vite/React app every component's CSS is global; prefix class names with the feature so two components can't share one.
topic: web
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** A new deck-picker used `fmt-chips`/`fmt-chip`, names the Constructed page already used for its format links. Each picked up the other's styles: the Constructed chips changed shape, and the picker's chips wrapped instead of scrolling.
**Fix:** Prefix classes with the feature (`deck-fmt`, `side-group`), grep for a class name before adding it, and screenshot the other pages that use similar names.
**Why:** Vite bundles every imported `.css` file into one stylesheet, so importing it from a component doesn't scope it. CSS Modules or a naming prefix are the only things keeping names apart.
**Also:** restyling a shared base class (`.tile`) in one feature leaks into every feature that uses it; scope the rule (`.tiles .tile`). Seen a second time, so the tester checks it on every UI change.
**Seen in:** arenaCoachLab deck picker and Constructed page; dashboard `.tile` leaking onto the Brain page; the live overlay's `.overlay-picks` still styled by an old rule in settings.css (caught by grep before it shipped).
