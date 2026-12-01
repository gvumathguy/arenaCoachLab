# Play rules: what the play-by-play flags judge, and why

The flags on a match's play by play (`src/core/analysis/playFlags.ts`) are prompts
to look again, not verdicts. This file is their baseline: the strategy ideas they
rest on, summarized in our own words from Wizards of the Coast's **Level One**
course, what the app checks today, and what it could check next.

The course: https://magic.wizards.com/en/news/feature/level-one-full-course-2015-10-05
(2014–2015 articles: the principles hold, the card examples are dated).

## Principles

**Mana and tempo**
- Mana unspent at the end of your turn is the clearest warning sign in a log. A missed
  land drop costs mana on every later turn, so it hurts more than it looks. *(Tempo; Basics of Mana)*
- Start near 40% lands (17 of 40, 24–25 of 60). Flood and screw are normal variance. *(Basics of Mana)*
- Enter-tapped lands and slow permanents are investments: good in long games, costly when
  early tempo decides. *(Investment)*

**Holding cards and mana**
- Holding instants with mana up is normal: cast at the last useful moment to hide
  information. Casting earlier is right when the opponent is tapped out. *(When to Cast Your Spells)*
- Holding a castable threat out of fear of cards the opponent may not have is
  "playing scared": it hands them extra draws. Caution is right when it closes off
  their realistic outs. *(Playing Safe and Playing Scared)*
- Arena marking a card castable is not a judgment that it was the best play. Flexible
  cards (X costs, modes, mana sinks) can sit for good reasons. *(Flexibility)*

**The deck's job**
- Aggro: spend mana early on threats, pay life for speed, attack the opponent's life
  rather than guard your own. *(Aggro Decks)*
- Control: answer, draw, and win late. It needs every land drop, keeps answers up, and
  counterspells are strongest when ahead and weakest when behind. *(Control Decks;
  Permission Spells)*
- Midrange: flexible threats and answers, stabilizes and then turns the corner; it lacks
  inevitability, so it must close. *(Midrange Decks)*
- Who is "the beatdown" can switch within a game: racing a faster opponent or trying
  to outlast a stronger late game both lose. *(Role Assignment)*

**Openings**
- Baseline: keep 2–5 lands, mulligan 0, 1, 6 or 7. In Limited a one-land keep is almost
  never right; six lands only with a standout spell. *(Mulligans; Mulligans Part II)*
- Constructed keeps depend on the deck and matchup: fast decks need early plays and
  mulligan more; slow decks can keep lands and answers. *(Mulligans Part III)*
- Being on the play is a real tempo edge; the draw suits slow, land-hungry games. *(Play or Draw)*

**Ahead and behind**
- Behind: play to your outs and keep the board complicated. Ahead: simplify with trades
  and think about how you could still lose. *(Playing From Ahead, Playing From Behind)*
- In a race, life is a resource whose last points matter most; chump early and you
  waste a creature, chump late and you lose the window. *(Damage Racing)*
- Threats win games and answers buy time; there are wrong answers but few wrong threats. *(Threats and Answers)*

**Sequencing**
- Plan the turn first. Attack before casting most creatures and sorceries; a land can
  wait until after combat to hide information. *(Sequencing)*

## Why you held it (the reasoning, not a catalog)

A rule per card would never end (The Wandering Emperor alone has several good reasons
to wait). So a play you could have made and didn't goes through the same few questions,
using only what the log shows (`heldPlay` in `playFlags.ts`):

1. **Was the mana used on their turn?** You cast something then (an instant, a flash
   card): the hold was the plan. Nothing is said.
2. **What could it have been waiting for?** A flash card waits for their turn: a
   surprise blocker, ambushing an attacker (The Wandering Emperor's −2), dodging their
   sorcery-speed answers. If they attacked and it stayed in hand, that's worth a look:
   flash was made for that moment. An affordable instant held up means you were keeping
   interaction ready.
3. **Where did the board stand?** Well ahead on board, holding a threat back can be
   playing around a sweeper.
4. **Did the reason pay off?** With a reason that fits, the flag is a softer note that
   names it ("Why you might have held it: …") and says the mana went unused. With no
   reason the log can see, it's a check. Control and midrange holding up answers is
   their plan, so nothing is said.

New reasons slot in as one more question (the opponent tapped out or not, a sweeper
already seen, life in burn range), not a rule per card.

## What the app checks today

| Flag | Rule | Role | Source |
|---|---|---|---|
| Missed land drop | Arena offered a land (or one sat in hand) and none was played; not on the last turn | Worded more strongly for control | Tempo; Control Decks |
| Spells left castable | Sorcery-speed spells Arena marked castable at your last main-phase priority, the mana unused on their turn, and no reason the log can see (else a note naming the reason) | Aggro, first three turns: "spend early mana on threats" | Tempo; Aggro Decks; Playing Safe and Playing Scared |
| Flash held through an attack | A flash card you could cast stayed in hand while they attacked you | All | When to Cast Your Spells |
| Didn't attack | Creatures Arena offered as attackers stayed home while they had no creatures (check), or two turns running while well ahead on board (note) | All | Attacking and Blocking; Playing From Ahead |
| Chump block | Your blocker died, nothing it blocked did, and you were still at 12+ life (note) | All | Damage Racing |
| Held up mana | You could afford an instant you held, they gave you no use for it, and a castable threat waited | Note for aggro only; control and midrange holding answers is their plan | When to Cast; Control Decks; Permission Spells |
| No flag | You cast something on their turn (a held Consult the Star Charts, a counterspell) | All | When to Cast |
| Risky keep | Seven cards with 0–1 or 6–7 lands | Limited wording for one-landers | Mulligans; Mulligans Part II |
| Stuck on lands / flooded | Context notes, not misplays | All | Basics of Mana |

The deck's role comes from its list (`src/core/analysis/deckRole.ts`): average mana value
≤ 2.6 with half or more creatures is aggro; 30% or fewer creatures, or half or more
instants and sorceries, is control; the rest is midrange.

## Next checks (the log can support them)

- **Combat, more:** all-in attacks while behind on board and life (the wrong role);
  attacks into open mana with a trick-sized gap. *(Role Assignment; Attacking and Blocking)*
- **Instant timing:** removal cast into the opponent's open mana when they'd be tapped
  out later. *(When to Cast Your Spells)*
- **Mulligans by role:** aggro keeps with no castable early play; control mulligans of
  playable hands. Uses the deck's curve and the opening hand. *(Mulligans Part III)*
- **Flooded with a sink:** a mana sink or X spell castable and unused while flooded. Needs
  oracle text the bundled card list doesn't have. *(Flexibility)*

## How combat is read

Each turn's attackers come from the `attackState` Arena puts on attacking creatures,
blocks from `blockState` with `blockInfo.attackerIds`, and on your turns the creatures
that *could* attack from the `DeclareAttackersReq` prompt (`gameLog.ts`). Checked on
messages built in Arena's shape; the first real games confirm the field names.

## Limits

- The log shows what you saw: your hand, both boards, life, and what Arena offered.
  It doesn't show the opponent's hand, so every flag stays a question.
- Flash comes from `public/data/flash.json` (`npm run flash`, Scryfall's keyword:flash game:arena; re-run after a new set). Cards that grant flash to others aren't covered.
- Lessons read (21 of 45; the Limited drafting and tournament-logistics lessons weren't
  needed for these checks): Basics of Mana, Basics of Card Advantage, Attacking and
  Blocking, Tempo, When to Cast Your Spells, Mulligans, Aggro Decks, Control Decks,
  Midrange Decks, Role Assignment, Permission Spells, Sequencing, Play or Draw,
  Investment, Playing From Ahead/Behind, Playing Safe and Playing Scared, Flexibility,
  Mulligans Part II and III, Damage Racing, Threats and Answers. "Tempo & Card Advantage:
  A Delicate Balance" is gone from Wizards' site (404).
