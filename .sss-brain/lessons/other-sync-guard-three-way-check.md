---
title: Guarding a local edit against overwrite needs a three-way check of base, local and remote, not a checksum of the last delivered copy.
topic: other
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** sync-brain.sh guarded a project's preferences.md with a checksum of the copy the last sync delivered. Once the project's edit had been sent back to sssBrain while sssBrain's copy also changed, the project copy matched neither the checksum nor the brain copy, so every sync stopped, and sending the edit back again changed nothing ("Brain already has these changes").
**Fix:** Keep the delivered file itself as the base (`.sss-brain/.preferences.base`, never forwarded). Allow the overwrite when the local copy equals the remote or the base, or when `git merge-file -p <local> <base> <remote>` merges cleanly and the result equals the remote (every local change is already there); stop otherwise. With no base, stop only when local and remote differ.
**Why:** A checksum can only say "changed since delivery", not "changes already upstream"; that question needs the base, the local copy and the remote copy together.
**Seen in:** sssBrain `brain/delegation-workflow` second review, 2026-12-02 (the reviewer agent).
