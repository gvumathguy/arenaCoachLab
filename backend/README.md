# backend/

For the Firebase **emulators only** (see `docs/BACKEND.md`). Nothing here is deployed, and
`firebase.json` at the repo root (Hosting) does not reference it.

- `firebase.emulator.json`: the emulators (Auth 9099, Firestore 8080, functions 5001, Realtime Database 9000). Not named `firebase.json`
  on purpose: a `firebase deploy` run in this folder finds no rules config. Always run with
  `--config backend/firebase.emulator.json --project demo-arenacoach` (the npm scripts do).
- `firestore.rules`: an unchanged **copy** of the live app's rules, so the Lab's writes are
  tested against the rules they will meet. Copied 2026-12-02 from `mtgArenaCoach/firestore.rules`
  (branch `gvu-claude`, commit `71033da`). The live repo stays the source: never edit this copy,
  re-copy it when the live rules change, and check with
  `diff backend/firestore.rules ../mtgArenaCoach/firestore.rules`.
  **One marked exception**: the blocks marked `pending live rules change: compPlan` (in
  `guardedUserFields` and `match /users/{uid}`: admins grant a complimentary plan), added 2026-12-03 to match
  live branch `claude/comp-plan` (not merged yet); the
  diff shows only that block until live has it, then re-copy.
- `database.rules.json`: an unchanged **copy** of the live Realtime Database rules (Online now:
  `status/{uid}/{tab}` written by its owner, read by admins on `adminEmails` or `admins`). Copied
  2026-12-03 from `mtgArenaCoach/database.rules.json`; same rule as `firestore.rules`: never edit,
  re-copy, check with `diff backend/database.rules.json ../mtgArenaCoach/database.rules.json`.
- `fixtures/lab-written-documents.json`: documents exactly as the Lab writes them, generated and
  checked by `src/core/services/backend/liveShape.test.ts` (`UPDATE_FIXTURES=1 npx vitest run
  src/core/services/backend/liveShape` to regenerate). For the live repo's Dart tests to read, so
  both sides test against the same documents; never edit it by hand.
- `functions/`: **test only**, stand-ins for the live `deleteAccount`, `setBlocked`, `findPlayer`
  and `listUsers` callables, run by the functions emulator (`npm run test:emulator` and
  `npm run emulators` install it with `npm ci --prefix backend/functions` first). `deleteAccount`
  deletes `users/{uid}` recursively, then the login; the admin three check the caller as live's
  `isAdminCaller` does, count a non-admin's call in `accessAttempts/{uid}`, and otherwise do what
  live's do (block: `blocked/{uid}`, login disabled, sessions revoked, shared profiles deleted) except
  the block email, which they never send (they record `email.status: skipped`). It throws at load unless `FUNCTIONS_EMULATOR` is set and the project id starts with
  `demo-`. Never deploy it; live's real functions live in the live repo.

## Seeding what the server writes (tests)

Documents only the server or an admin writes (`blocked/{uid}`, `users/{uid}.forceSignOutAt`)
are seeded in the emulator tests through the emulators' REST APIs with the owner token, which
skips the rules (`src/core/services/backend/emulator/backend.emu.ts`, `asServer` and
`asServerFields`):

- Firestore: `PATCH http://127.0.0.1:8080/v1/projects/demo-arenacoach/databases/(default)/documents/<path>`
  with `Authorization: Bearer owner` and `{"fields": {...}}` (add
  `?updateMask.fieldPaths=<field>` to leave the other fields alone); `DELETE` the same URL to remove it.
- Realtime Database: `PUT http://127.0.0.1:9000/<path>.json?ns=demo-arenacoach-default-rtdb` with
  `Authorization: Bearer owner` (the admin test seeds `adminEmails/<key>: true`, as live's `adminListMirror` trigger would).
- Auth (an admin disabling a login): `POST http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-arenacoach/accounts:update`
  with `Authorization: Bearer owner` and `{"localId": "<uid>", "disableUser": true}`.
