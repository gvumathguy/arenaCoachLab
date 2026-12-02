---
title: In a cloud session, sign the Firebase CLI in with the Firebase MCP `firebase_login` tool (link, session ID, pasted code) before a deploy, without being asked.
topic: firebase
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** A deploy step (`firebase deploy`, `npm run deploy:lab`) failed with "Failed to authenticate, have you run firebase login?". The session stopped and listed options, though the user had always signed in by opening a link and pasting back a code.
**Fix:** Before deploying from a cloud container, call `firebase_login` (Firebase MCP) with no arguments. If it isn't signed in, it returns a URL and a session ID. Show the user both, ask them to check the browser shows the same session ID, and ask for the authorization code. Then call `firebase_login` again with `authCode`. The CLI shares the login; deploy straight after. Never put the code in files, commits or the brain.
**Why:** Cloud containers start fresh with no Firebase credentials. Interactive `firebase login` can't take input from the session, but the MCP tool's link-and-code flow can.
**Seen in:** arenaCoachLab, after PR #47.
