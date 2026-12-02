# Arena Coach design library

Options for the areas the roadmap reaches next. Open `index.html` for the comparison page
(every option with its 1440 and 390 screenshots). Each option is a static page; app-screen
mockups load `_shared/app.css` (a copy of `src/styles/tokens.css` plus a plain frame) and
have a light/dark switch. Demo data and invented card names throughout; no card images, card
art, mana symbol files or other brands' logos are stored here.

| Area | Options | Recommended | Date |
|---|---|---|---|
| Brand mark | `brand/a.html` Ledger badge · `brand/b.html` Mosaic step · `brand/c.html` One line (SVG sketches: `brand/{a,b,c}.svg`, `brand/logo-{a,b,c}.svg`) | **C · One line** | 2026-12-02 |
| Landing page (arenacoach.io) | `landing/a.html` Proof first · `landing/b.html` Quiet ledger · `landing/c.html` Try it now | **A · Proof first** (with C's drop zone as the closing call to action) | 2026-12-02 |
| Match page / play by play | `match/a.html` Review graph · `match/b.html` Turn rail · `match/c.html` Scrubber and board | **A · Review graph** (B's rail for the phone list, C's Play/step controls) | 2026-12-02 |
| Draft overlay (Limited) | `draft/a.html` Ranked list and build rail · `draft/b.html` Docked side panel | **B · Docked side panel** for the live overlay (A as the full-screen view) | 2026-12-02 |
| First run: connect your Arena log, empty dashboard | `firstrun/a.html` Three steps · `firstrun/b.html` Ghost dashboard · `firstrun/c.html` Drop and go (each with Nothing connected / Watching / After the move states) | **A · Three steps** in B's hero, with B's ghost tiles below | 2026-12-02 |
| Coach page | `coach/a.html` Answer with receipts · `coach/b.html` Coach desk · `coach/c.html` Question first | **A · Answer with receipts** (C's grouped starters for the empty state, B's conversation list behind a button) | 2026-12-02 |

Why these two next (run 2, 2026-12-02):
- **First run and the empty dashboard**: teammates start testing the Lab now and the swap to arenacoach.io makes every player connect the MTGA folder once more, so this is the screen everyone sees first.
- **Coach page**: the Coach just changed to work without a deck and got the head-with-question-mark icon; the page should say what the Coach used and show its evidence before testers judge it.

Next candidates, in order: phone layout and bottom bar, deck page header and stats, Limited and run pages, public profile.

Shared data: `_shared/coach-data.js` (one conversation, the Coach icon path from `Icon.tsx`), `_shared/firstrun-data.js` (copy from `core/firstGames.ts` and `LOG_PATHS`). Screenshots show the Coach composer in the page flow (it is sticky in the browser).

Status: options only. Nothing here is in the app; the coordinator and the user pick.

## References (vetted 2026-12-02)

Found with a Nimble Web Search Agent run (96 sources read) plus a Firecrawl read of
untapped's companion page. Ideas only: no layouts, logos, art or copy taken.

### Brand mark
- Lucide design language, https://lucide.dev/contribute/icons/design-principles : 24px grid, one centred stroke, round caps and joins, shared geometry across a family. Our marks keep 1.6px (the Lab's existing weight).
- Phosphor, https://phosphoricons.com : one weight per context; duotone as an "active" variant idea.
- Material iconography, https://m3.material.io/styles/icons : derive the icon family's corner vocabulary from the logo (their Crane / Shine / Diamond cases). This is the rule behind options A, B and C.
- untapped.gg, https://untapped.gg : the brand mark stays quiet and constant; section marks carry the variety.
- op.gg, https://www.op.gg : status ("New", "Beta") as a separate chip, never baked into a mark.
- chess.com, https://www.chess.com : one icon, title, action rhythm repeated per section. Avoid: full-color icons next to rich imagery.
- Mobalytics, https://mobalytics.gg : strict equal-size grid for a mark family. Avoid: too many marks at once.

### Landing page
- Plausible, https://plausible.io : benefit headline, "View live demo" as product proof, proof in tiers.
- Linear, https://linear.app : the real UI is the hero image; quiet type lets the interface carry the hierarchy.
- Raycast, https://www.raycast.com : interface fidelity as proof; an honest requirements line by the button.
- PostHog, https://posthog.com : AI demo labelled "sample data". Avoid: several calls to action in the hero.
- untapped.gg companion, https://mtga.untapped.gg/companion : before / during / after-game rhythm, honest numbers. Avoid: data-freshness caveats buried.
- Arena Tutor (Draftsim), https://draftsim.com/arenatutor/ : says plainly that it reads the log. Avoid: shipped placeholder text.
- DotaDog, https://www.dotadog.com : one trust line under the button that answers install worries.

### Match page
- chess.com Game Review, https://support.chess.com/en/articles/8584089-how-does-game-review-work : graph and move list linked (click a point to jump), key moments with "Next", a coach line on top. Avoid: provisional analysis shown as final.
- Lichess analysis, https://lichess.org/analysis : plain, specific errors when imported data fails to parse.
- Mobalytics companion, https://mobalytics.gg : expandable post-game rows. Avoid: showing every widget at once.
- op.gg match detail, https://www.op.gg : every chart shares one time axis.
- FotMob, https://www.fotmob.com : events with the reason attached; "Differentiate Without Color Alone".
- ESPN scoreboard, https://www.espn.com/nfl/scoreboard : summary, play by play and box score as sibling views.
- HSReplay / Deck Tracker, https://hsreplay.net : a scannable card-event replay. Avoid: locked rows inside a table (gate features, not rows).

### Draft overlay
- untapped Draftsmith, https://mtga.untapped.gg/draftsmith : a tiered badge with the number; ratings that adapt to your picks; the suggested 40 afterwards.
- 17Lands card data, https://www.17lands.com/card_data : letter grades as bands of win rate around the mean, always next to the number. Avoid: dense filter strings.
- HSReplay Arenasmith, https://hsreplay.net/arenasmith/ : grades adjusted for your deck. Avoid: a free tier that hides the value.
- HearthArena, https://www.heartharena.com : archetype and curve awareness beyond raw win rate.
- MTGA Assistant, https://mtgaassistant.net : hide/show, left/right alignment. Users' complaint: text too small to scale.
- Firestone, https://www.firestoneapp.com : cards by mana value with bars; shows the sample behind each number.
- Ability Draft Plus, https://abilitydraftplus.com : an honest "not recognised" state instead of a wrong guess.
- Outdraft, https://outdraft.org : recalculates after every pick and says exactly what it reads.

### First run (connect the log, empty dashboard)

Read with Firecrawl unless marked; Nimble's Web Search Agent run returned an ungrounded summary this time, so only what I could check is kept.
- 17Lands Getting Started, https://www.17lands.com/getting_started : one canonical page in order (account, Detailed Logs, install, log location per OS, then "visit your page after playing"), and it says when data appears (within 10 minutes). Avoid: per-OS walls of text shown all at once; fold the OS you are not on.
- Plausible install check, https://plausible.io/docs/troubleshoot-integration : the dashboard opens at once with a banner that checks the install and says the result, with "check again" and manual steps if it fails. Honest "no data yet is not broken". Avoid: blank zeroed charts with no caption.
- Untapped.gg MTGA help, https://help.hearthsim.net/en/collections/1921604-untapped-gg-mtg-arena : two plain questions as the whole entry ("How can I start tracking my games?", "How do I supply my log file?"). Avoid: hiding the log path from power users who need it to troubleshoot.
- HSReplay Deck Tracker, https://hsreplay.net/battlegrounds/overlay/ (search snippet): one trust sentence at the download, "only reads publicly available game log files, never modifies the game client". Avoid: the privacy promise only in an FAQ.
- PostHog onboarding docs, https://posthog.com/handbook/wizard-and-docs/onboarding-docs (search snippet): the in-app setup and the getting-started docs share one text, as our `firstGames.ts` already does for the tutorial, Sync messages and dashboard. Avoid: the two drifting apart.
- Squoosh, https://squoosh.app : the page itself is the drop target and clicking opens the native picker too. Avoid: a drop zone with no button (keyboard and touch users).
- Sentry first-event wizard, https://docs.sentry.io (not re-read this run): the setup screen flips to success the moment the first event lands. Avoid: an indefinite spinner; say what you are waiting for and when you last checked.

### Coach page
- chess.com Game Review, https://support.chess.com/en/articles/8584089-how-does-game-review-work : the coach line is anchored to a specific move in your game, with key moments to step through. Avoid: advice not tied to a moment in the player's game.
- Perplexity, https://www.perplexity.ai/help-center/en/articles/10352895-how-does-perplexity-work (help snippet): numbered citations in the answer that open the source. Our sources are the player's own games and turns. Avoid: one undifferentiated source dump.
- VS Code Copilot Chat context, https://code.visualstudio.com/docs/chat/copilot-chat-context : context is added with # or an Add Context button and shown as chips in the prompt box. Avoid: the assistant silently guessing its context.
- Cursor context, https://cursor.com/learn/context : context as editable objects in the composer, explained as a working memory. Avoid: unbounded context that quietly changes answers.
- Notion AI, https://www.notion.com/help/guides/how-to-get-better-answers-from-notion-ai : a source picker narrows what the AI looks through (our "All games / a deck"). Avoid: a picker that hides what is currently selected.
- Strava Athlete Intelligence, https://support.strava.com/en-us/articles/15401629-athlete-intelligence-on-strava : the summary sits on the activity, "Say more" for detail, and "Give feedback" (helpful / unhelpful) under it. Avoid: no way to say an answer was wrong.
- Duolingo Max Explain My Answer, https://blog.duolingo.com/duolingo-max/ (search snippet): the AI entry point appears at the mistake. For us: an "Ask the Coach about this turn" link from a play flag on the match page. Avoid: a detached chat with no memory of the item discussed.
