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
- Platforms: web, Windows, macOS. Prices: AI Coach $19.99/month; All access $149/year.
- Limit: unofficial Fan Content; this Lab build uses made-up decks that stay in the browser.
- Numbers: Ember Rush 10–6 (63%), 12–6 after Sync; a Sync finds 6 new games.

| id | idea | picture (kind) | screens |
|---|---|---|---|
| hero | deck tracker and coach for Arena players | deck window on the lit sky ground, Sync card looping (object) | 1 |
| decks | every deck gets its own tab | app-frame: deck list (`window`) beside the open Ember Rush tab (object) | 1 |
| sync | one button syncs your games | three cards: `checklist`, `notify`, `stat` (fragments) | 1 |
| coach | ask about the deck you're on, on the dark band | split: `chat` rising (fragment); marquee of formats merged last (moment) | 1–2 |
| questions | the buyer's last questions | none (FAQ, calm section) | 1 |
| close | open the app | the big button (footer-statement) | 1 |
