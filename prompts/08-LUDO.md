# Implementation prompt — Ludo for BoardConnect

Act as a senior multiplayer board-game engineer. Implement **only Ludo** in the existing BoardConnect platform. This implementation must support the six-player capacity already defined for BoardConnect and must have precise, tested movement rules.

## 1. Inspect the existing project

Inspect the complete uploaded BoardConnect ZIP if attached. If no ZIP is provided, inspect the exact GitHub repository URL supplied by the user; do not guess it. If neither is available, ask for the repository URL before changing code. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, shared catalogue/contracts, server registry, room/game services and tests. Do not rebuild shared platform functionality.

## 2. Fixed requirements

- Game id: `ludo`.
- Players: 2–6.
- Modes: real players, humans mixed with bots, or one human playing with bots.
- Bot levels: Easy, Medium, Hard, Impossible.
- JavaScript/JSX only; no TypeScript or TSX.
- React + Phaser 4 board, Node/Express/Socket.IO authoritative game, Neon PostgreSQL only.
- Reuse shared rooms, action IDs, state versions, session persistence and reconnect.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. BoardConnect Six-Seat Ludo Ruleset v1.0

Classic Ludo sets often use different board and house-rule variants. Do not claim every commercial edition uses the same rules. Implement a clearly named **BoardConnect Six-Seat Ludo Ruleset v1.0** with an original, mathematically defined six-arm board. It must work for 2, 3, 4, 5 or 6 players without leaving phantom seats or uneven, ambiguous paths.

### Board topology

Use a regular six-seat/hexagonal design:

- One circular shared track of 60 numbered cells.
- Six player start cells at shared-track indices 0, 10, 20, 30, 40 and 50.
- Each seat has a private home lane of 6 cells leading to its own goal.
- Every player's route begins at their own start cell and traverses 50 shared-track steps before entering their six-cell private home lane. Define `homeEntryIndex = (startIndex + 50) mod 60` and use a consistent progress model in code and tests.
- Four tokens per player. Token progress `-1` means base; progress `0` means on the player's start cell; progress 1–50 maps onto the shared track; progress 51–56 maps into private home lane; progress 56 is the finished goal.
- Assign board-seat positions evenly for groups: 2 players use seats `[0,3]`; 3 use `[0,2,4]`; 4 use `[0,1,3,4]`; 5 use `[0,1,2,4,5]`; 6 use all six seats. Sort participants by platform seat order before assigning these board-seat indices. Document and test the mapping.
- Design an original hexagonal board graphic with clearly marked starts, safe cells, home lanes and goal areas. Never paste a commercial Ludo board image.

Safe cells are all six start cells and the six additional cells at `(seatStartIndex + 5) mod 60`. Tokens on safe cells cannot be captured. Define the exact mapping in one board-geometry module, not scattered UI code.

### Turn and movement rules

1. Each player owns four same-colour tokens in their base. The server rolls a six-sided die; the client only requests `ROLL_DICE` and cannot submit a die face.
2. A token may leave base only on a six. It enters the player's own start cell with progress 0.
3. A token already on the route advances by the server die result. If multiple tokens can move, the player chooses one after the roll. If no token can legally move, the turn passes after the roll.
4. A six grants an extra roll. If a player rolls three consecutive sixes in the same turn, the third roll is cancelled and the turn ends; moves completed by the first two rolls remain. Reset the consecutive-six counter after any non-six or turn change.
5. To finish, a token must reach the last home-lane cell (progress 56) with an exact roll. A roll that overshoots cannot move that token. The player wins when all four tokens reach goal.
6. Landing on one opposing token on a non-safe shared-track cell captures it and sends it to base. Do not capture in a home lane. If the destination contains two or more opposing tokens, it forms a blockade and the move is illegal.
7. Two or more tokens of the same colour on one shared cell form a blockade. Other players cannot land on or pass through that cell. The owner may move one of their own tokens through their own blockade, but must not finish a move on an occupied blocked cell if that would exceed the allowed stack rules. Define and test this rule consistently.
8. Same-colour tokens may share a cell. Safe cells never capture. A player must select a legal token after the die roll; if no token is legal, the turn passes.
9. Default bonus roll is on six only; no bonus roll for capture or finishing a token. Do not add extra bonus-roll variants unless separately configured and tested.
10. No token may move backwards. A finished token cannot move again.
11. When a player finishes all four tokens, they are the winner. The match ends immediately; do not continue turns.

The server must use one canonical progress-to-position conversion function and validate every intermediate cell along a move so a token cannot jump over a blockade. If a token would be blocked partway through the requested move, reject that token as a legal choice; the player may select a different legal token or pass if none exists.

## 4. Server engine

Create `apps/server/src/games/ludo/engine.js` plus `boardGeometry.js`, `movement.js`, and tests. Register `ludo` in `apps/server/src/games/registerGames.js`.

`createInitialState` includes ruleset version, topology version, seat mapping, tokens, dice/turn state, consecutive six counter, safe-cell set, home lanes, turn order, status and player identifiers. `getPublicState` reveals all token positions and dice results. `validateAndApplyAction` handles `ROLL_DICE`, `MOVE_TOKEN`, and any required pass/turn advancement. Server randomness is injectable in tests and secure in production. Do not accept client dice values, final positions, capture claims or winners. Enforce the active actor, seat, room membership and state version. Ensure a rolled value can be used only once and that a move action uses the exact pending server roll.

Bot moves must be ordinary `MOVE_TOKEN` choices validated by the same engine; bot rolls use the same server dice generator as human rolls.

## 5. Bot difficulty

- Easy: chooses any legal token with simple progress preference.
- Medium: prioritises captures when safe, entering tokens from base, and progressing tokens toward home.
- Hard: weighs threat exposure, safe-cell landings, blockades, captures, multiple tokens and endgame exact-roll chances.
- Impossible: strongest practical lookahead/probabilistic policy using only known board state and future rolls as unknown. Do not allow the bot to inspect future die values or manipulate server randomness. Bound search time and use Worker Threads if needed.

Difficulty may affect decision quality, not the die distribution or legal rules.

## 6. Phaser experience

Create `apps/web/src/features/games/ludo/`. Render an original hexagonal six-seat board with all shared cells, six private home lanes, four bases/token areas, safe-square markings, token numbers/colours and finish areas. Provide a clear current-player indicator, animated server-confirmed dice, token selection/highlighting, legal-move preview, move history, player standings, capture/blockade feedback, extra-roll indicator, sound/mute and rules/settings panel. Make token targets reliably tappable on mobile and tablet. Keep the board responsive and ensure a token can be identified even when multiple same-colour tokens stack.

The client may request a roll or select a token only. It must display the server's result. Never pre-roll a local die or move a token before server confirmation. Handle reconnect by restoring the persisted public board, pending roll and current turn.

## 7. Rulebook

Write full BoardConnect Six-Seat Ludo v1.0 instructions: six-seat geometry, supported player counts and seat mapping, token base/start, die and six rule, triple-six cancellation, exact home entry/finish, capture, safe cells, blockades, turn flow, win condition and worked diagrams. Include an original labelled six-arm diagram with a route explanation and examples of legal/blocked movement. Clearly distinguish BoardConnect's custom six-seat layout from other Ludo variants.

## 8. Tests

Test 2–6 seat mappings; track indices and wraparound; each player's home-entry mapping; all token progress transitions; base entry only on six; exact home finish and overshoot; six bonus rolls; three consecutive six cancellation; counter reset; legal token selection; safe cells; single-token capture; multi-token blockade; blockade crossing rules; same-colour stacks; no backward movement; finished token immobility; win after four finishes; server-only dice generation; bot legality and difficulty; stale version; duplicate action; out-of-turn actions; room reconnect; and mobile board rendering. Add property-based tests over every seat/cell to ensure route symmetry and no out-of-range positions. Run full lint, Vitest, Vite build and relevant Playwright/Socket.IO tests. Mark the game available only after all required checks pass.
