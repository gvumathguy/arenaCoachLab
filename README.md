# Arena Coach Lab

Arena Coach as a web app, being brought to parity with the live Flutter app
(`docs/PARITY.md`). Sync reads your real Arena `Player.log` in the browser
(connect the MTGA folder, upload it, or drop it on the page); demo data is there
until you do. Accounts, plans, Coach, social and admin are still fakes behind
service interfaces. Nothing about you leaves the browser.

| Folder | What's in it |
|---|---|
| `src/core/` | Models, log parsers, card data, stats, services (real and fake) |
| `src/features/` | Dashboard, decks, analysis, formats, coach, overlay, account, plans, social, admin, settings |
| `public/data/` | Bundled card list (from the live app) |
| `docs/` | Parity checklist, design, brain log, comparison screenshots |
| `.sss-brain/`, `.claude/skills/` | SSS team brain (copied from sssBrain) |

## Quick start

```bash
npm ci && npm test && npm run dev
```

Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
