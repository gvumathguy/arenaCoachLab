# Landing page plan (taste-skill)

1. Kind: **software** (page type software, site-kind software). An MTG Arena companion app.
2. Deal: hero `collage` · palette **client's own** via `start.mjs brand` (muted blues, near-black,
   grays, espresso; the user set it, so it replaces the dealt `blue-black-cornflower`) · type
   `urbanist` (Urbanist + DM Mono, self-hosted) · moment `marquee-row` · nav `nav-centre`
   (dealt `nav-cards`, re-dealt: no photographs) · footer `footer-statement` · close `close-type` ·
   rhythm `dark-band` (on a dark page the inverse band is the light cream one) · buttons `tonal` ·
   mark `stack` · ground `sky` · no shader effect (none needed; keeps the page light).

Voice: technical-dry. Exact, not cold; sure, not loud. "You" for the player, the product as the
subject in feature lines. Sentences 8–16 words. No humour in the hero or FAQ. House words: deck,
tab, Sync, game, record, Player.log. Never: virtue words, a pun on "coach", a strip of claims.

Fact sheet (from mtgArenaCoach README/ARCHITECTURE and the Lab fixtures):
- What: reads Arena's Player.log, one tab per deck colored by its mana, one Sync button, an AI coach.
- Platforms: web, Windows, macOS. Prices (src/core/billing/products.ts): Pro $7.99/month or $69/year;
  Pro + Coach $19.99/month or $179/year; Sync, deck tabs and 5 Coach questions a week free.
- Limit: unofficial Fan Content; this Lab build uses made-up decks that stay in the browser.
- Numbers: Ember Rush 10–6 (63%, 9.1 turns); a Sync finds 6 new games (the demo data).

| id | idea | picture (kind) | screens |
|---|---|---|---|
| hero | deck tracker and coach for Arena players | the app's Decks page (scaled) on the lit sky ground, the dashboard's Sync after a sync (object) | 1 |
| decks | every deck gets its own tab | the app's Decks page header: format chips, deck tabs, Ember Rush and its stats (object) | 1 |
| sync | one button syncs your games | three cards, the app's Sync button in each state: ready, adding games, synced (object) | 1 |
| coach | ask the Coach, with or without a deck, on the cream band | split: the app's Coach page in its light theme (object) | 1 |
| questions | the buyer's last questions | none (FAQ, calm section) | 1 |
| close | open the app | the big button (footer-statement) | 1 |

App previews (2026-12-02): every preview is the app's own UI redrawn in `src/landing/previews.css` with the
app's tokens (light tokens for the Coach on the cream band); `src/landing/previews.test.ts` keeps the tokens,
demo decks, Coach icon and plan prices equal to the app's.
