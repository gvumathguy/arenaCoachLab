# Arena Coach design library

Options for the areas the roadmap reaches next. Open `index.html` for the comparison page
(every option with its 1440 and 390 screenshots). Each option is a static page; app-screen
mockups load `_shared/app.css` (a copy of `src/styles/tokens.css` plus a plain frame) and
have a light/dark switch. Demo data and invented card names throughout; no card images, card
art, mana symbol files or other brands' logos are stored here.

| Area | Options | Recommended | Date |
|---|---|---|---|
| Stat highlights (standout / needs work) and character for bare pages (Sign in, Coach, Export) | `../stat-highlights/index.html` A Tint and chip · B Edge glow · C Quiet underline; before/after for the 3 barest pages; spec `../stat-highlights/SPEC.md` | **A · Tint and chip** (80% Wilson rule with minimum samples, one standout and one needs-work per group) | 2026-12-03 |
| Brand mark | `brand/a.html` Ledger badge · `brand/b.html` Mosaic step · `brand/c.html` One line (SVG sketches: `brand/{a,b,c}.svg`, `brand/logo-{a,b,c}.svg`) | **C · One line** | 2026-12-02 |
| Landing page (arenacoach.io) | `landing/a.html` Proof first · `landing/b.html` Quiet ledger · `landing/c.html` Try it now | **A · Proof first** (with C's drop zone as the closing call to action) | 2026-12-02 |
| Match page / play by play | `match/a.html` Review graph · `match/b.html` Turn rail · `match/c.html` Scrubber and board | **A · Review graph** (B's rail for the phone list, C's Play/step controls) | 2026-12-02 |
| Draft overlay (Limited) | `draft/a.html` Ranked list and build rail · `draft/b.html` Docked side panel | **B · Docked side panel** for the live overlay (A as the full-screen view) | 2026-12-02 |
| First run: connect your Arena log, empty dashboard | `firstrun/a.html` Three steps · `firstrun/b.html` Ghost dashboard · `firstrun/c.html` Drop and go (each with Nothing connected / Watching / After the move states) | **A · Three steps** in B's hero, with B's ghost tiles below | 2026-12-02 |
| Coach page | `coach/a.html` Answer with receipts · `coach/b.html` Coach desk · `coach/c.html` Question first | **A · Answer with receipts** (C's grouped starters for the empty state, B's conversation list behind a button) | 2026-12-02 |
| Phone layout and bottom bar | `phone/a.html` Labelled five · `phone/b.html` Ledger · `phone/c.html` Compact table (shots at 1440, 390 and 430) | **A · Labelled five** (C's bar-steps-aside-while-typing for the Coach, C's pinned-column table for Analysis) | 2026-12-02 |
| Ways into the Coach (from a play flag, from a deck page) | `askcoach/a.html` Carry a chip · `askcoach/b.html` Answer in place · `askcoach/c.html` Side panel | **C · Side panel** at ≥1024px with **A · Carry a chip** on phones (B's "Started from" line and ask-cost label) | 2026-12-02 |
| Draft pop-up (always-on-top window over the game) | `overlay-popup/a.html` Top pick large · `overlay-popup/b.html` Two columns · `overlay-popup/c.html` Pick first, with a tracker (all states side by side: `overlay-popup/index.html`; shots in `overlay-popup/shots/`) | **Chosen: A · Top pick large** with C’s “Your colours · Your picks ›” tracker line at the top. Build spec: `overlay-popup/spec.md` | 2026-12-02 |

Why these two next (run 2, 2026-12-02):
- **First run and the empty dashboard**: teammates start testing the Lab now and the swap to arenacoach.io makes every player connect the MTGA folder once more, so this is the screen everyone sees first.
- **Coach page**: the Coach just changed to work without a deck and got the head-with-question-mark icon; the page should say what the Coach used and show its evidence before testers judge it.

Why these two next (run 3, 2026-12-02):
- **Phone layout**: teammates test on phones; the bar's five items, the More sheet and dense stats at 390 decide whether the Lab feels like an app there.
- **Ways into the Coach**: the Coach now cites turns; the next step is asking from the turn or deck itself, and saying in the Coach what it is looking at.

Run 3 also fixed two design-check findings from run 2: `firstrun/a.html` lost its kicker label above the heading (the heading now carries it), and `coach/c.html` got real size steps (headings ≥1.25× body). Both re-shot.

### Draft pop-up (run 4, 2026-12-02)
The overlay becomes a small always-on-top window opened from the Lab with the Document Picture-in-Picture API, so the picks sit on the same screen as the game. Each option shows seven states at 360×560 and 300×420 (P1 p1, P1 p2 after a red first pick, P2 p5 with a set-aside card, P2 p12 with late picks ignored, waiting, finished with the land plan, and the free-plan lock), the Your picks view, and two composites over a placeholder game scene at 1440 (grey rectangles, no game interface drawn).

How the suggestions work (the user’s rule, 2026-12-02):
- Pack 1 pick 1: one list, **Best cards**, on card quality alone (no colour logic).
- From pick 2: two separate lists, **Best overall** (open to a new colour or a pivot; each card says “Yours” or “Adds U”) and **Best in your colours** (sticking with what you have).
- Your colours come from the picks that count: set-aside picks don’t count, and late low-value picks don’t either. Proposed default: from pick 10 of a pack, a pick graded C or lower starts as “Late · not counted”; Count it brings one back.
- The pop-up’s Your picks view has a Set aside toggle on every pick, with the hint “Throwaway picks? Set them aside so they don’t steer your colours.” Alternative wording the user suggested: “Move throwaways to the sideboard in Arena”. That only works **if Arena’s log supports it**: whether Player.log records sideboard moves during a draft is unverified, so the in-pop-up toggle is the dependable path.
- “Your colours” is always written as letters with counts (“Your colours: R 8 · W 5 · not counted 3”), never colour alone.

Browser limits the user should know (verified on Chrome for Developers and MDN, 2026-12-02):
- **Chrome and Edge 116+ on desktop** (Opera too). MDN now also lists Firefox 151+; Safari and all mobile browsers have no support. The Lab should feature-detect (`'documentPictureInPicture' in window`) and keep today’s overlay page as the fallback.
- It floats over other windows, including a game in windowed or borderless fullscreen, but **not over exclusive fullscreen** (operating-system behaviour, not stated on those pages; check in Arena’s own display settings before promising it).
- **The page can’t place the window**: the player drags it; the browser remembers the last position and size (`preferInitialWindowPlacement` resets it). The page can ask for a starting width and height, and resize only on a click.
- **It closes when the Lab tab closes** (it never outlives its opener) and can’t navigate; one per tab. Opening needs a click (a user gesture).
- The thin title bar is the browser’s own (site origin, back-to-tab, close); `disallowReturnToOpener` hides back-to-tab.

Next candidates, in order: deck page header and traced line art, replay motion, Limited and run pages, ladders and social, public profile.

Shared data: `_shared/phone-data.js` (nav from `nav.ts`, icon paths from `Icon.tsx`, a demo dashboard), `_shared/phone-screens.js` + `phone.css` + `frames.css` (phone screens and frames), `_shared/askcoach-screens.js` + `askcoach.css` (the flagged turn, deck header and Coach context), `_shared/coach-data.js` (one conversation, the Coach icon path from `Icon.tsx`), `_shared/firstrun-data.js` (copy from `core/firstGames.ts` and `LOG_PATHS`). Screenshots show the Coach composer in the page flow (it is sticky in the browser).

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

### Phone layout and bottom bar

Read with Firecrawl unless marked.
- Material 3 navigation bar, https://m3.material.io/components/navigation-bar/guidelines : 3–5 destinations, every item labelled, one active indicator, badges on the icon; the bar may hide on scroll but not with a screen reader on. Avoid: a bar for more than five destinations (use a menu or rail).
- Apple HIG tab bars, https://developer.apple.com/design/human-interface-guidelines/tab-bars : single-word labels; keep the bar visible across sections (a modal may cover it); tabs navigate, they never act. Avoid: overflow "More" tabs, which hide what is in them; ours is a deliberate, labelled sheet, so each row says what it holds.
- NN/g, Basic patterns for mobile navigation, https://www.nngroup.com/articles/mobile-navigation-patterns/ : tab bars stay persistent and suit five or fewer options at proper touch size; hidden menus are the least discoverable. Avoid: putting the main sections behind a menu.
- NN/g, Mobile tables, https://www.nngroup.com/articles/mobile-tables/ : number-heavy tables can keep narrow columns; when a table must swipe, lock the first column and show that more is to the side. Avoid: making people rotate the phone.
- Strava's tab change, https://road.cc/content/tech-news/new-look-incoming-stravas-app-layout-283095 : five tabs (Home, Maps, Record, Groups, You) with profile and training folded into "You" to make room. For us: fold account items into More rather than add a sixth tab. Avoid: renaming tabs often; regulars lose their place.
- chess.com app (search snippet only, store and community pages): Home, Puzzles, Learn, Watch and More along the bottom, the same five-plus-More shape as ours. Avoid: a More that grows into a second app.

### Ways into the Coach

- Duolingo Explain My Answer, https://blog.duolingo.com/explain-my-answer-now-free/ (page text via search): the button sits on the right or wrong result itself, and the explanation shows your answer next to the rule. For us: "Ask the Coach about this turn" under the play flag. Avoid: a paid-only gate on the moment of doubt (they reversed it).
- VS Code inline chat, https://code.visualstudio.com/docs/chat/inline-chat : start from the selection, the prompt is scoped to it, a hint appears when you select. For us: the turn or deck is the selection. Avoid: hidden scope.
- Visual Studio Copilot Chat context, https://learn.microsoft.com/en-us/visualstudio/ide/copilot-chat-context-references?view=visualstudio : the open file and selection are added automatically, and a References list under each answer shows what was used. Our "Used:" line plus numbered turns.
- GitHub Copilot in the IDE, https://docs.github.com/copilot/using-github-copilot/asking-github-copilot-questions-in-your-ide (search snippet; the page read returned nothing useful): references the open file or selection by default, or right-click "Reference File in Chat". Avoid: context the user cannot see (a VS Code issue, microsoft/vscode#251453, shows people tiring of approving suggested context, so add it by default and make it removable).
- Gemini in Gmail, https://support.google.com/mail/answer/14355636 : a side panel next to the open mail, sources added with "Add sources" or "@", and a plain "may suggest inaccurate information" note. For us: the side panel option and "Answers can be wrong". Avoid: side panels that cover the thing being discussed on small screens.
- Notion AI "Ask AI" (snippets: Notion help and Zapier's guide): highlight text or open a block's menu, choose Ask AI, and the AI works on that block. Avoid: an AI entry on every block; ours sits only on flags and the deck header.
- chess.com Game Review (vetted in run 2): the coach line is tied to a move. The model for anchoring the answer to a turn.

### Draft pop-up (always on top)

Read with Firecrawl on 2026-12-02 unless marked.
- Chrome for Developers, Document Picture-in-Picture, https://developer.chrome.com/docs/web-platform/document-picture-in-picture : any HTML in an always-on-top window; floats on top, never outlives the opener, can’t be navigated, position can’t be set by the site; `width`/`height` are requests the browser may reduce; `display-mode: picture-in-picture` for PiP-only CSS. Avoid: assuming the window opens where you want it; design for any corner.
- MDN, Document Picture-in-Picture API, https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API : one window per tab, secure context only, `pagehide` when it closes (put the content back in the page); compatibility table: Chrome/Edge 116, Opera 102, Firefox 151, no Safari or mobile. Avoid: losing state when the window closes; the overlay page must pick up where the pop-up left off.
- Google Meet picture-in-picture, https://support.google.com/meet/answer/13665919 : a small version of the real UI with only the controls that matter in it (mic, camera, hand, chat, leave); drag the top to move, drag an edge to resize; a setting for when it opens on its own. For us: only the picks, your colours and Your picks, with the full overlay a click away. Avoid: their note that maximising another window hides it; say plainly that it can’t sit over exclusive fullscreen.
- Overwolf, In-game and overlay windows, https://dev.overwolf.com/ow-native/guides/product-guidelines/app-screen-behavior/in-game-overlays/ : “avoid semi-transparent widgets or overlays that reduce clarity”, don’t block critical game UI, remind people of the controls inside the widget. Why the pop-up is opaque and compact. Avoid: see-through panels over busy art.
- untapped.gg Draftsmith, https://mtga.untapped.gg/draftsmith : ratings that adapt to the cards you have chosen, and a recommended deck after the draft or sealed opening. Our two lists make the adaptation visible (overall vs your colours). Avoid: a single number that silently mixes quality and colour fit, so the player can’t tell why a card moved.

