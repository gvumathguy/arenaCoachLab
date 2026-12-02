# backend/

For the Firebase **emulators only** (see `docs/BACKEND.md`). Nothing here is deployed, and
`firebase.json` at the repo root (Hosting) does not reference it.

- `firebase.emulator.json`: the emulators (Auth 9099, Firestore 8080). Not named `firebase.json`
  on purpose: a `firebase deploy` run in this folder finds no rules config. Always run with
  `--config backend/firebase.emulator.json --project demo-arenacoach` (the npm scripts do).
- `firestore.rules`: an unchanged **copy** of the live app's rules, so the Lab's writes are
  tested against the rules they will meet. Copied 2026-12-02 from `mtgArenaCoach/firestore.rules`
  (branch `gvu-claude`, commit `71033da`). The live repo stays the source: never edit this copy,
  re-copy it when the live rules change, and check with
  `diff backend/firestore.rules ../mtgArenaCoach/firestore.rules`.
- `fixtures/lab-written-documents.json`: documents exactly as the Lab writes them, generated and
  checked by `src/core/services/backend/liveShape.test.ts` (`UPDATE_FIXTURES=1 npx vitest run
  src/core/services/backend/liveShape` to regenerate). For the live repo's Dart tests to read, so
  both sides test against the same documents; never edit it by hand.
