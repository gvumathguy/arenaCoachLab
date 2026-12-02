---
title: When a log parser handles one kind of data in a message and returns, check the same message can't also carry another kind; Arena's login message holds the rank and the deck list.
topic: other
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** After an Arena restart, the Lab hid every deck the player hadn't played since (reds, test, blacks) as "deleted in Arena". The parser reset its deck list at the login message (StartHook), then saw `"constructedClass"` in the same message, read the rank and returned. The deck summaries were never read, so the "login list" held only the decks played afterwards.
**Fix:** In a branch that handles one kind of data, return only when the message carries nothing else the parser wants (here: no `DeckSummaries` or `"Decks"`). Test with a message built like the real one, carrying both kinds of data, and assert both are read.
**Why:** Test fixtures are often minimal (a login message with only decks), so a combined message never appears in them. Any state reset before the early return makes the loss worse: silently dropping data turns into actively removing it.
**Seen in:** arenaCoachLab `src/core/log/mtgaLogParser.ts` (`block`), ported from the live app's `mtga_log_parser.dart`, which should be checked for the same early return.
