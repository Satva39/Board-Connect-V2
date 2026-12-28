# Implementation prompt — Snake & Ladders for BoardConnect

Act as a senior browser-game engineer. Implement **only Snake & Ladders** in the existing BoardConnect platform. Do not rebuild the website foundation.

## 1. Inspect the project before changing it

First inspect the full uploaded BoardConnect ZIP if one is attached. If no ZIP is attached, inspect the exact GitHub repository URL supplied by the user; never guess a repository. If neither source is available, ask for the repository URL before editing. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, `packages/shared/src/catalog.js`, `packages/shared/src/contracts.js`, `apps/server/src/games/registry.js`, `apps/server/src/games/registerGames.js`, the room/game services and all relevant tests. Preserve the existing architecture and working code.

## 2. Fixed integration requirements

- Game id: `snake_ladders`.
- Player count: 2–8.
- Modes: real players only, host + real players + optional bots, and one human host playing with bots.
- Bot difficulty choices: Easy, Medium, Hard, Impossible. Because this is predominantly a chance game, difficulty must **not** manipulate dice, change ladder/snake positions, or secretly improve a bot's odds. It can control response pacing, auto-ready behaviour and personality only; explain this clearly in the UI.
- Use JavaScript/JSX only. No TypeScript/TSX.
- Use React for controls and Phaser 4 for the board, tokens, dice animation and effects.
- Use the existing Node/Express/Socket.IO server, game-action service, Neon PostgreSQL persistence, room seats, sessions and reconnect. Neon PostgreSQL is the only database.
- Follow `docs/GAME_INTEGRATION_CONTRACT.md` exactly.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. BoardConnect ruleset v1.0

Create an original 10×10 board numbered 1–100 in a serpentine reading path. Use original art and SVG/Phaser shapes; do not copy a branded commercial board image. Include start, finish, ladders and snakes with a visible legend. Store a fixed, documented board definition as game configuration so all clients see exactly the same layout.

Use a board definition with these connections unless a collision/route invariant test requires a carefully documented correction:

- Ladders: 3→22, 5→8, 11→26, 20→29, 27→56, 36→44, 51→67, 71→91, 80→100.
- Snakes: 17→4, 19→7, 21→9, 43→34, 50→31, 54→34, 62→19, 64→60, 87→24, 93→73, 95→75, 98→79.

BoardConnect default rules:

1. All player tokens start off the numbered board at position `0`.
2. A six-sided die is rolled by the server. Any roll from 1–6 moves a token from 0 to that square; after joining the board, the token moves by the rolled number.
3. A player must land on exactly square 100 to win. A roll that would exceed 100 leaves the token in place.
4. On landing at a ladder's lower endpoint, move the token to its upper endpoint. On landing at a snake's head, move it down to its tail. Resolve exactly one connection per roll; connection destinations must not trigger a second connection.
5. No extra turn on a six by default. Offer a host-selected `extraTurnOnSix` rule setting (default `false`). If enabled, award one bonus roll, but enforce a finite, tested turn limit if needed to prevent loops.
6. A player wins immediately when their token reaches 100. Do not continue the round after the winning action.
7. Turn order follows active seat order. Disconnected participants retain their seat and can rejoin from persisted state.
8. No player elimination, player-to-player collision penalty, or token blocking exists in v1.0.

Persist the exact board/rule configuration in the match state so a future settings change cannot rewrite an already-started match.

## 4. Server rules engine

Create `apps/server/src/games/snake_ladders/engine.js` and focused tests. Implement `createInitialState`, `getPublicState`, `validateAndApplyAction` and `getBotAction`. Register the engine using `registerGameEngine('snake_ladders', engine)` in `registerGames.js`.

Only the active player may roll. The browser must send an intent such as `{ type: 'ROLL_DICE' }`; it must never submit a die face, destination square or winner. Generate die outcomes server-side with a secure random source and make the randomness testable through dependency injection. Reject a move with an invalid turn, unsupported action, stale version, finished match or unauthorized room member. Return a fully derived `publicState` with each player's current square and last roll. Add an action-history summary suitable for a replay/timeline.

The bot must issue the same `ROLL_DICE` action as a human. Never bias the random result by difficulty.

## 5. Phaser and UX

Create a responsive Phaser board view under `apps/web/src/features/games/snake_ladders/`. Show all 100 squares, all ladders/snakes, player tokens, current turn, last roll, turn order, move log, host rule settings and mute control. Make tokens visually distinct and readable at phone/tablet widths. Animate the die roll, token movement, ladder climb, snake slide and win celebration, while respecting reduced-motion settings. Provide accessible HTML controls for Roll and sound/mute; do not rely only on canvas pointer targets. The board must resize without overflowing or clipping its controls.

Never animate a move before the server accepts it. While a roll is pending, disable duplicate submissions. On accepted response, animate to the server-provided destination. On a state-version conflict, fetch the saved public state and render it without replaying an unconfirmed action.

## 6. Rulebook

Replace the Snake & Ladders placeholder in the rulebook with full BoardConnect v1.0 instructions: board layout, entering the board, dice/turn sequence, exact finish, each ladder/snake connection, extra-turn setting, winning, reconnect and examples. Include an original labelled board diagram or small illustrative SVG. Clearly label optional house rules and do not describe them as the default.

## 7. Tests and completion criteria

Test every board connection; all 100 square mapping positions; initial token state; rolls 1 and 6; exact finish; overshoot; ladder and snake resolution; no chain resolution; extra-turn setting on/off; active-turn enforcement; winner completion; duplicate action IDs; stale versions; reconnect; bot action legality; and 2–8 participant turn order. Add Playwright coverage for desktop and mobile board rendering. Run full lint, Vitest, production Vite build and relevant Playwright tests. Register the engine only after tests pass. Report exact changed files and any checks you could not run.
