---
name: ux-research
description: Find the best websites and apps to take design inspiration from for an SSS product, pull out what makes them work, and turn it into two or three theme mockups to compare (palette, type, card and section feel, motion). Use when a look is still open - a new app or site, a redesign, a new theme, "find references", "mock up some options" - before the builder starts on screens.
---

# UX Research Skill

## Objective
Give the team a few concrete, comparable directions, each backed by real
references, so the look is chosen on evidence rather than taste alone. The
output is mockups people can open side by side, plus a recommendation.

## Process
1. **Brief, in five lines:** who it's for, what they should feel, what the
   screen must do, constraints (brand colors, platform, WUBRG or other fixed
   colors, accessibility), and references the user already gave. Ask the
   coordinator for anything missing instead of guessing a brand.
2. **Find candidates (6-10):** the user's references first, then:
   - Firecrawl search (`mcp__Firecrawl__firecrawl_search`) across galleries
     (awwwards, dribbble, siteinspire, godly, land-book, mobbin for apps),
     direct competitors, and well-made products in the same job;
   - Taste Engine `search_similar_brands` from the best reference so far.
3. **Vet to 3-4:** open each (Firecrawl `scrape` with `branding`, or Taste
   Engine `extract_website`); keep the ones that fit the brief, with one line
   each on what to take (separation of cards, a color pairing, a header style)
   and what to avoid. Never copy a logo, illustration, photo or exact layout.
4. **Pull out the system** of each keeper: palette (with contrast), type
   pairing, radius and edges, spacing rhythm, how sections are separated, how
   clickable things look, motion character.
5. **Mock up 2-3 themes** as static pages in `mockups/<yyyy-mm-dd>-<topic>/`,
   one HTML file per theme, all with the **same real content** so only the
   look differs:
   - Landing and marketing pages: build on the taste-skill kit and run its gate.
     App screens (dashboards, lists, settings): plain HTML and CSS with tokens
     at the top and the project's own fonts; the taste-skill gate is built for
     landing pages, not app screens.
   - Use the project's real screens as content (a dashboard, a list, a detail).
   - Color: muted base plus one or two accents; check text contrast (4.5:1).
     Run the dataviz validator on any color pair that carries data (win and
     loss, chart series), and check accents against fixed colors like the
     mana shades so an accent never reads as data.
   - Motion notes, not motion code: what moves, how long (emil skills).
6. **An image of every theme.** Screenshot each mockup at 1440 and 390 wide
   (Playwright is preinstalled in SSS cloud sessions; take viewport-height
   shots too, so fixed phone bars sit where they would on a phone). Name them
   `<theme>-1440.png` and `<theme>-390.png`. People pick from pictures, not
   hex codes: every theme in the report and on the comparison page shows its image.
7. **Comparison page** `mockups/<…>/index.html`: one card per theme with its
   1440 image (and the 390 image beside it), name, one-line feel, palette
   swatches, and a link to the live mockup; then the recommendation. This is the
   page the coordinator publishes for the user.
8. **Review before handing back:** run the `impeccable` skill's critique on each
   mockup when it's installed (it covers app UI and dashboards, not only
   landing pages), and fix what it flags that fits the brief.
9. **Compare and recommend** (report below), ranked by `.sss-brain/preferences.md`.
10. **After the pick (a separate spec brief):** write `spec.md` beside the mockups (tokens, components,
    states, widths, motion notes, files it touches) so the builder can start
    without asking.

## Report
```
UX: <topic> — <n> themes
References kept: <site — what we took> (3-4 lines)
Theme A "<name>": <one line>; palette <hexes>; type <pair>; fed by <refs>
  Image: mockups/<…>/a-1440.png (phone: a-390.png)
  Good for: … / Watch out: …
Theme B …
Recommendation: <theme> because <reason tied to the brief>
Files: mockups/<…>/index.html (comparison page with every theme's image), a.html, b.html, c.html, screenshots
Gaps: <anything you couldn't do and what tool would have done it>
```
Publishing, sharing and picking are the coordinator's and the user's: don't
publish pages or change the product.
