---
title: In jsdom tests, Motion's exit animations may never finish; assert the closed state, not that the element is gone.
topic: testing
projects: [arenaCoachLab]
updated: 2026-12-01
---
**Problem:** A card-preview popover inside `<AnimatePresence>` (rendered through a portal) closed on Escape in the browser, but `waitFor(() => expect(queryByRole('dialog')).toBeNull())` timed out in Vitest: the element stayed in the DOM.
**Fix:** Assert the state that drives the exit (`aria-expanded="false"` on the trigger, or the component's open flag), or give exits only `opacity` so Motion falls back to its JS driver. Keep at least one real-browser check (Playwright) that the element really leaves.
**Why:** jsdom has no Web Animations API, and some exit transitions (scale/transform through a portal) never report completion there, so AnimatePresence never unmounts the child. Other dialogs in the same app passed only because their exits were simpler.
**Seen in:** arenaCoachLab CardName hover preview (Escape test).
