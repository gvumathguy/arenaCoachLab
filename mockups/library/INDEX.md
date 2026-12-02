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
