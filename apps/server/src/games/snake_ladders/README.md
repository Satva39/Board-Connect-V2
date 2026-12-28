# Snake & Ladders — BoardConnect v1.0

The authoritative rules are implemented in `engine.js`; the fixed match board is defined in `board.js`. The engine uses `node:crypto`'s `randomInt(1, 7)` by default. Tests inject a deterministic die source through `createSnakeLaddersEngine({ randomDie })`.

Every match stores a snapshot of the complete board and selected rules. `currentTurnMemberId` always points to a `room_members.id`; on completion it is `null`. The browser submits only `{ type: 'ROLL_DICE' }`. The engine derives the move, connection, winner, next seat and replay summary.

## Bot difficulty

`getBotAction` returns the same `ROLL_DICE` intent for all four difficulty levels. Optional `getBotDelayMs({ bot })` is a pacing-only hook consumed by the shared bot coordinator: Easy 1100 ms, Medium 800 ms, Hard 520 ms and Impossible 300 ms. It does not alter dice values, board layout, movement, legal actions or win probability. The standard engine validation and persistence pipeline is still used for each bot roll.

## Optional rule

`extraTurnOnSix` is disabled by default. If selected by the host before match start, a six gives the same player another roll. A hard cap of five rolls in a single turn prevents loops. The setting is copied into the match state, so editing room settings after a match starts cannot change the active match.
