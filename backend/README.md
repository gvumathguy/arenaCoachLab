# backend/

For the Firebase **emulators only** (see `docs/BACKEND.md`). Nothing here is deployed, and
`firebase.json` at the repo root (the `lab` Hosting target) does not reference it.

- `firebase.json`: the emulators (Auth 9099, Firestore 8080). Always run with
  `--config backend/firebase.json --project demo-arenacoach` (the npm scripts do).
- `firestore.rules`: an unchanged **copy** of the live app's rules, so the Lab's writes are
  tested against the rules they will meet. Copied 2026-12-02 from `mtgArenaCoach/firestore.rules`
  (branch `gvu-claude`, commit `71033da`). The live repo stays the source: never edit this copy,
  re-copy it when the live rules change, and check with
  `diff backend/firestore.rules ../mtgArenaCoach/firestore.rules`.
