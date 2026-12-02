# Investigator notebook

## 2026-12-02: every game type (checklist item 3)

Goal: find where the Lab's Player.log parsing and game records go wrong for every game type
before the player tests them in the real game. Bo1/Bo3 per format, sideboard swaps, Brawl,
events, concessions both ways, draws, timeouts, mulligans.

How: small Player.log inputs in Arena's shape (room state events with `finalMatchResult.resultList`,
GRE `GameStateMessage`s with `gameInfo.results`, `EventSetDeckV2`) run through the real `parseLog` and
`importParsed`, then `record()` for the match tally. All in
`src/core/log/investigation.gametypes.test.ts`: `it` = right today (regression coverage),
`it.fails` = confirmed wrong (each says what Arena does and what the Lab does). Each `it.fails` was
also run as a plain `it` to check it fails on the stated assertion, not on a test bug.

The fixtures in `src/core/log/fixtures/` are synthetic (the live app's test logs). None has a
Bo3 game 2/3 sideboard step, a Brawl deck, a mulligan concession or a timeout, so those shapes
come from Arena's known message formats. Where that matters it's marked below.

### Verdicts

| Case | Verdict | Test |
|---|---|---|
| Bo1 Standard (Ladder, Play) | Right | `Bo1 and Bo3 per format` |
| Bo3 Standard (Traditional_Ladder, Constructed_BestOf3) | Right | same |
| Bo1/Bo3 Historic (Historic_Ladder, Historic_Play, Traditional_Historic_Ladder) | Right | same |
| Bo1/Bo3 Pioneer (Explorer_Ladder, Traditional_Explorer_Ladder, Pioneer_Ladder) | Right (filed as Pioneer) | same |
| Quick/Premier Draft, Sealed (Bo1); Traditional Draft/Sealed (Bo3) | Right: Limited, set code, deck becomes Limited | same |
| Bo3 2-1: one record per game, games 2-3 post-board, play/draw per game, one match win | Right | `Bo3 2-1 …` |
| Match with no GRE detail | Right: one record from the room result | `a match with no GRE detail …` |
| Bo3 sideboard swap (Arena re-sends ConnectResp) | Right | `Arena connecting again …` |
| **Bo3 sideboard swap as Arena logs it (SubmitDeckResp)** | **Wrong** (shape needs a real line, see below) | `it.fails … SubmitDeckResp …` |
| Brawl / Historic Brawl format, Bo1, event name | Right (both show as "Brawl") | per-format table |
| **Brawl commander** | **Wrong**: dropped from the deck | `it.fails the commander is kept …` |
| **Brawl free mulligan** | **Wrong if** mulliganCount counts the free one (likely; needs a real line) | `it.fails a free Brawl mulligan …` |
| Midweek Magic (`Midweek_Magic_…`) | Right: deck's format, Bo1, readable name | `events` |
| Midweek Magic real id (`MWM_…`?) | Needs a real log line | none |
| Direct Challenge Bo1, Bo3 2-0 | Right: deck's format | `events` |
| **Direct Challenge Bo3 ending after one game** | **Wrong**: filed Bo1 | `it.fails a Bo3 Direct Challenge …` |
| You concede / they concede, Bo1 mid-game | Right: result, `Concede`, turns | `conceding` |
| Concession with no GRE game-over state | Right: result from the room | same |
| You concede game 2 of a Bo3, game 3 played | Right | same |
| Bo1 conceded during mulligans, no GRE game-over state | Right: one room record, no hand detail | same |
| **Game conceded during mulligans with a game-over state at turn 0** | **Wrong**: counts as "kept 7 with 0 lands" | `it.fails a game conceded during mulligans …` |
| **Bo3 game conceded during mulligans without a game-over state** | **Wrong**: game dropped, a 2-1 win filed as a LOSS | `it.fails Bo3: a game conceded during mulligans …` |
| **Bo3, opponent leaves after you lost game 1** | **Wrong**: match filed as a LOSS | `it.fails Bo3: the opponent leaving …` |
| **Drawn game (`winningTeamId: 0`)** | **Wrong**: filed as a loss | `it.fails a drawn game …` |
| Drawn game with no winningTeamId | Right | `draws` |
| **Drawn match in the record** | **Wrong**: counted as a loss | `it.fails a drawn match is not counted …` |
| Timeout (`ResultReason_Timeout`) | Right if Arena uses that string (needs a real line) | `timeouts` |
| Your mulligan to 6: keptCards, opening hand of 6, lands | Right | `mulligans` |
| Opponent's mulligans | Right (on the replay; not shown on the record) | same |
| **Mulligan to 4 or fewer** | **Wrong**: shows 5 | `it.fails a mulligan to four …` |

### Root causes and fixes

1. **The match result comes from game records, not from Arena.** When a game has GRE detail,
   `importParsed` writes only the games the GRE stream holds (`src/core/log/toLab.ts:112-123`) and
   never uses `m.outcome`. `record()` then works out each match from its records
   (`src/core/analysis/util.ts:20` `matchWon`: wins > half). Any game missing from the GRE stream
   flips the tally: a 2-1 win where a won game is missing, or an opponent leaving after game 1, is
   filed as a loss. The games go missing because `GameLogReader` keeps only games that reached turn 1
   when they have no game-over state (`src/core/log/gameLog.ts:189`, `:225`).
   *Fix:* in `importParsed`, add a record (from `m.gameResults`) for every game the room's resultList
   has and the GRE stream lacks, and put the match outcome on every record (for example a
   `matchOutcome` field) so `matchWon` uses Arena's result when it's there.

2. **Draws read as losses, twice.** `GameLogReader.build` reads only `winningTeamId`
   (`src/core/log/gameLog.ts:492`, `:505`, `:511`). A draw has `winningTeamId: 0` (as in the
   live app's own test log), 0 isn't the player's seat, so `won` is false and the record has no
   `draw`. `buildMatch` checks `ResultType_Draw` (`src/core/log/mtgaLogParser.ts:551`), but the game
   record wins. Separately `record()` counts every non-win as a loss (`src/core/stats.ts:10-11`).
   *Fix:* in `build`, treat `result === 'ResultType_Draw'` (or winningTeamId 0) as `won: null`; in
   `record()`, count draws apart (`{ wins, losses, draws }`) and leave them out of losses. The match
   page also shows a draw as "Lost" (`src/features/match/MatchPage.tsx:63`) and the match report says
   "They won the game" (`src/core/analysis/matchReport.ts:26`).

3. **Game 2/3 decks only come from ConnectResp.** A game's deck is the last
   `GREMessageType_ConnectResp` (`src/core/log/gameLog.ts:196-200`, `:228`). Client-to-GRE messages are
   never read. Arena sends ConnectResp when the client connects to the match, and between games it
   asks for the deck (`GREMessageType_SubmitDeckReq`) and the client answers with the new 60
   (`ClientMessageType_SubmitDeckResp`). If that holds, the Lab never records a sideboard swap.
   *Fix:* read `payload.submitDeckResp.deck.deckCards` from the client-to-GRE message and use it as the
   next game's `deckCards`.

4. **Brawl commander dropped.** `applyCards` reads `MainDeck` and `Sideboard` only
   (`src/core/log/mtgaLogParser.ts:418-425`). Arena keeps the commander in `CommandZone`.
   *Fix:* read `CommandZone` (and `Companions`) into a `commander` field on `ArenaDeck`/`Deck`, and
   count them in the deck's colors.

5. **keptCards ignores the format and the floor.** `keptCards: Math.max(5, 7 - g.mulligans)`
   (`src/core/log/toLab.ts:208`; type `7 | 6 | 5` in `src/core/models.ts:44`). Brawl's first mulligan
   is free, and a mulligan to 4 or fewer reads as 5. A game that ended before anyone kept a hand still
   gets `keptCards` and `landsInOpener: 0` (`:208-209`).
   *Fix:* pass the format into `gameResult`, subtract one free mulligan for Brawl, widen the type to
   numbers down to 0, and leave `keptCards`/`landsInOpener` unset when the game never reached turn 1
   (`g.openingHand` empty and `g.turns === 0`).

6. **Bo is guessed from the event id and the game count.** `classifyEvent` reads Bo3 from the id
   or from `gamesInMatch > 1` (`src/core/log/eventFormat.ts:44`; called with wins + losses at
   `src/core/log/toLab.ts:107`, which also leaves drawn games out of the count). Every GRE
   `gameInfo` says `matchWinCondition` (`MatchWinCondition_Best2of3` /
   `MatchWinCondition_SingleElimination`), which the Lab never reads. A Bo3 Direct Challenge that ends
   after one game is filed Bo1.
   *Fix:* keep `matchWinCondition` on `ArenaGame` (or the match) and let it decide Bo, falling back
   to the id.

### Lines that would settle the open cases

- **Sideboard swap:** a Bo3 log from the end of game 1 to the first game-2 `GameStateMessage`. Look
  for a client line whose JSON has `"type": "ClientMessageType_SubmitDeckResp"` and
  `submitDeckResp.deck.deckCards`, and check whether a second `GREMessageType_ConnectResp` appears
  before game 2. If ConnectResp is sent again with the new list, cause 3 goes away (that case passes).
- **Brawl free mulligan:** a Brawl game where the player mulligans once. Read the `players` entry for
  the player's seat in the `GameStateMessage` at turn 1: `"mulliganCount": 1` with 7 cards in the
  hand zone confirms cause 5 for Brawl; `0` means Arena doesn't count the free one.
- **Draw:** a drawn game's GRE `GameStateMessage` with `"stage": "GameStage_GameOver"`, and the
  `results` entry inside it. Does it carry `"winningTeamId": 0`, or leave it out?
  (`record()` counts a draw as a loss either way.)
- **Timeout:** the game-over `results` entry for a game lost on the clock. Check the `reason` string
  (`ResultReason_Timeout`?). The UI only words `Timeout` (`src/core/analysis/matchReport.ts:37`).
- **Concession during mulligans:** a game conceded at the mulligan prompt. Is there a
  `GameStage_GameOver` `GameStateMessage` at all (with no `turnNumber`), or only the room's
  `resultList`? Either way the Lab is wrong today (two cases above), in different ways.
- **Opponent leaves a Bo3 between games:** the `finalMatchResult.resultList`. Is there a second
  `MatchScope_Game` entry, and what `reason` does the `MatchScope_Match` entry carry?
- **Midweek Magic:** the `eventId` on `reservedPlayers` in a Midweek Magic room event. If it starts
  `MWM_`, the name shows as "MWM …" (`cleanEventName`, `src/core/log/eventFormat.ts`), not "Midweek Magic".
- **Brawl `ConnectResp`:** whether `deckMessage.deckCards` includes the commander or puts it in
  `commandZoneGRPIds`. If the commander is in `deckCards`, `refineDeck`'s exact match
  (`src/core/log/mtgaLogParser.ts`, `refineDeck`) never matches a Brawl deck.
- **Direct Challenge Bo3:** the `eventId` (`DirectGame` for both Bo1 and Bo3?) and `matchWinCondition`.

### Next to investigate

- Brawl GRE: the command zone (`ZoneType_Command`). The commander cast from it may be missed as
  "cast", and the replay's battlefield/hand don't show it.
- Bo3 game 2/3 `onPlay` when the GRE skips `Phase_Beginning` on turn 1 (the opening hand is captured
  only there, `gameLog.ts:321`).
- Rejoining a match after a disconnect: a second ConnectResp and a full `GameStateMessage` mid-game
  could reset or duplicate the game (`dedupeGames` keeps the longer one).
- Player.log rolling over mid-match (Player-prev.log holding game 1, Player.log games 2-3):
  `mergeLogs` joins games, but the room's `Playing` state and the deck choice live in the older file.
- Alchemy and Timeless queues (filed as Historic by design), and Jump In / Cube event names.
