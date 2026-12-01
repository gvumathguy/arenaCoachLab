# Arena Coach Lab: logo, grouped sidebar, deck picker, untapped-style cards: design

Date: 2026-12-01
Status: draft, waiting for approval
Builds on: `2026-12-01-lab-full-build-design.md` (palette, motion rules, no backend, Fan Content notice all still apply)

## Intent

The user is fixing what feels off in the working Lab before testing real
data. Four changes: the Lab should carry the real Arena Coach logo, the
sidebar should split into the real app's groups, the deck picker should
work with many decks across formats, and cards and sections should borrow
untapped.gg's clear separation and stronger color.

## Goals

1. **Logo.** The real Arena Coach mark (`mtgArenaCoach/app/assets/branding/logo.svg`:
   rising bars, gold trend arrow, five-color strip) on the Lab's dark
   background, used in the app sidebar, the landing page header and the favicon.
   The "Lab" tag stays next to the name.
2. **Sidebar groups,** from the real app's `nav_groups.dart`, in its order:
   - Your games: Dashboard, Decks, Ladders, plus Analysis (Lab only)
   - Formats: Constructed, Brawl, Limited
   - AI tools: Coach, Overlay, Export
   - Account: Settings, plus Tutorial (Lab only)
   - Lab: Brain
   Each group gets a small heading and its own icon color, as the real app does.
3. **Deck picker (approach A, picked by the user).**
   - Row 1: format chips (All, then each format that has decks, with a count)
     and an "All decks" button.
   - Row 2: that format's decks as tabs, keeping the sliding color indicator.
     When the row is wider than the screen, it scrolls by mouse wheel, drag and
     arrow buttons, with a fade at the cut-off edge. The selected deck scrolls
     into view.
   - "All decks" opens a searchable list grouped by format; picking a deck
     goes to it and sets the format chip.
   - On phones, row 2 becomes one button showing the current deck that opens
     the same list.
4. **untapped.gg as a reference** for cards and sections: each card clearly
   edged and raised from the page, section headers that read as headers (label
   plus rule), and a stronger accent per section, all within the Lab palette.

## Non-goals

- Linking an Arena account or reading `Player.log` (parked until this version works right).
- New screens or data.
- Copying untapped.gg's layout, fonts, logo or exact colors.

## Anti-goals

- A sidebar that reads as a long flat list (the problem being fixed).
- A deck reachable only by a hidden scroll.
- Group or accent colors that clash with the WUBRG shades or fail contrast.
- Breaking the landing page's design gate, phone overflow checks or existing tests.

## Constraints

- The logo comes from SSS's own repo; redraw it as inline SVG in the Lab. No
  Wizards mana symbols (the five-color strip is plain bars, as in the real logo).
- Palette stays muted blues, blacks, grays and espresso; WUBRG stays standard.
- Motion follows the emil skills: the indicator slide stays, list open/close
  is short, nothing new pulses (the real app's breathing glow is left out).
- Keyboard: format chips and deck tabs keep arrow-key behavior; the list is a
  dialog with search focus, Escape to close and focus returned.

## Approaches (deck picker)

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Format chips, then a scrollable deck strip with arrows, plus a searchable "All decks" list | Two rows of controls; closest to today | **Picked** |
| B | One deck switcher button with a grouped, searchable list | Most compact; can't see or click between decks at a glance | Used only on phones |
| C | Deck list down the side, grouped by format | Most visible; takes width from charts | Rejected |

## My calls (correct any of these)

- **Logo colors:** gold arrow and five-color strip in the Lab's mana shades; the
  violet bars become the Lab's steel blue; the badge sits on the Lab's
  near-black with a gold edge, as in the real mark.
- **Lab-only pages:** Analysis under Your games, Tutorial under Account, Brain in its own Lab group.
- **Group colors,** muted for the Lab: Your games steel blue, Formats gold
  (crema), AI tools off-white, Account gray, Lab espresso.
- **Card surfaces:** take a little of untapped's warmth (surfaces lean
  espresso rather than blue-gray) while the page background stays near-black.
- **Phone bottom bar** keeps Dashboard, Decks, Analysis, Coach; "More" lists the rest under the same group headings.
- **Brain log:** new entries for wherever the brain helps or is missing.

## Left to the builder

- Exact sizes, chip styling and the arrow and fade details.
- The light-theme versions of group and accent colors (validated for contrast).
