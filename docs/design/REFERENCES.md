# Design references

Inspiration only. Per taste-skill, no reference site's code, copy, images,
fonts, or signature effect is copied into the Lab.

## curious.co (Taste Engine extraction, 2026-12-01)

What it is: a theatrical, gold-on-black site with heavy custom type.

| Found | Taken into the Lab |
|---|---|
| Extreme type-scale contrast: 100px display straight down to 30px subhead | Landing hero uses a very large display size with a big drop to the subhead, no in-between steps |
| Tracked small-caps labels at fluid sizes (`max(12px, min(1.5vw, 1.5vh))`) | `.eyebrow` label style: uppercase, wide tracking, 12–13px |
| Pure black base with one warm metallic accent (`#CFA963` gold) | Near-black blue base, with **crema** (`#c9a47c`) as the single warm accent, alongside espresso |
| Springy overshoot only on small controls (toggle knob, cursor) | Overshoot spring only on the theme toggle knob; everything else ease-out (emil `animate`) |
| Scroll reveals | One entrance per landing section, seen once per visit |
| Custom fonts (RodfatOne/Two, RestlessYouth) | **Not taken.** Inter Tight (display) + Inter (text), self-hosted via Fontsource |

## awwwards.com (screenshot via Firecrawl)

- Huge, tightly set grotesk headline, centered, lots of air above and below.
- The product shown inside a frame on a calm background, under the headline.
- Small meta line (date, score) above the headline as an eyebrow.

Taken: the hero layout idea (eyebrow → huge headline → product in a frame).
The Lab's "product in a frame" is the real dashboard UI rendered live.

## dribbble.com "dark dashboard" (screenshot via Firecrawl)

- Rounded tiles on a near-black base, one big number per tile with a small label.
- Ring/radial meters for a single percentage.
- Thin dividers instead of heavy borders; one accent color per screen.

Taken: stat tiles with one big tabular number, a win-rate ring on the deck
page, hairline dividers. Mana colors are the only saturated color on screen.

## Final tokens

See `src/styles/tokens.css`. Dark base `#0d0f12`, surfaces `#171b21` /
`#1f252d`, muted steel-blue accent `#7b98b6`, espresso `#3a2a22` / `#5b4135`,
crema `#c9a47c`. WUBRG: `#F4ECD0`, `#4B9FE0`, `#8A7B8E`, `#B3261E`, `#3FA862`.

## Motion rules applied (emil skills)

- `animate`: ease-out `cubic-bezier(0.23, 1, 0.32, 1)` for entrances and page
  moves, press feedback 140ms scale 0.97 (CSS), UI moves ≤ 300ms.
- `choreograph`: one entrance per container; page swaps are crossfades with
  `AnimatePresence mode="popLayout"`; forward goes left, back goes right;
  no stagger on tab content (high frequency); reduced motion keeps opacity
  and drops movement (`MotionConfig reducedMotion="user"`).
