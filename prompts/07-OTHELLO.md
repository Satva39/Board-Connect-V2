# Implementation prompt — Othello for BoardConnect

Act as a senior deterministic board-game and AI engineer. Implement **only Othello (Reversi)** in the existing BoardConnect platform.

## 1. Inspect source before editing

Inspect the full uploaded BoardConnect ZIP if supplied. If there is no ZIP, inspect the exact GitHub repository URL supplied by the user. Never guess a repository URL. If neither source is provided, ask for the repository URL before editing. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, shared contracts/catalogue, game registry, room/game services and tests. Preserve the platform and all other games.

## 2. Fixed requirements

- Game id: `othello`.
- Exactly 2 players: Black and White.
- Modes: real-vs-real, human-vs-bot and spectator read-only where supported.
- Bot choices: Easy, Medium, Hard, Impossible.
- JavaScript/JSX only, no TypeScript or TSX.
- React + Phaser 4 board, Node/Express/Socket.IO authoritative rules and Neon PostgreSQL only.
- Reuse the common platform for room seats, sessions, saving, reconnect, action IDs and state versions.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. Standard Othello rules

Implement standard 8×8 Othello with an original board visual. Use a documented coordinate convention (for example A1–H8) consistently across UI, server state and tests.

Initial position: four discs in the centre. Place White at D4 and E5, Black at D5 and E4; Black moves first. On a turn:

1. A player places one disc on an empty square that brackets one or more contiguous opponent discs in a straight line (horizontal, vertical or diagonal) between the newly placed disc and an existing disc of the player's colour.
2. Flip every bracketed opponent disc in all eight directions. A move is legal only if at least one opposing disc is flipped.
3. A player with no legal move must pass automatically. The UI should show the pass clearly. A player with one or more legal moves cannot voluntarily pass in v1.0.
4. The game ends when the board is full or neither player has a legal move. Count discs. Higher count wins; equal count is a draw.
5. A match is not won by a king/check concept; there are no kings or captures beyond disc flipping. Do not mix Chess rules into Othello.
6. The server computes legal moves, pass state, final count and winner. The client cannot send a claimed flip list or final score.

Persist the ruleset version, board, active colour, move number, pass count, move history and scores in the canonical state. Store each move in a stable coordinate notation for replay.

## 4. Server engine

Create `apps/server/src/games/othello/engine.js` plus board/ray-scanning helpers, legal-move enumeration and scoring helpers. Register `othello` in `apps/server/src/games/registerGames.js`.

Implement `createInitialState`, `getPublicState`, `validateAndApplyAction` and `getBotAction`. A client sends a placement intent `{ type: 'PLACE_DISC', square: 'D3' }` only. The server checks correct player colour/turn, bounds, emptiness, brackets in all 8 directions, flips all and only legal discs, handles forced pass, checks game end and computes winner. Reject a placement that flips no discs or any action after completion. Do not accept client-computed `flippedSquares`, score or `winner` fields.

The state must be small, plain JSON and deterministic. Extract a pure `getLegalMoves(board, colour)` helper and use it for both engine validation and bot selection; avoid duplicated legality implementations. For spectators and both players, the board is fully public, but no player should be able to make an action in spectator mode.

## 5. Bot algorithms

Implement a common legal-move search with these levels:
- Easy: random selection from the legal-move set.
- Medium: weighted heuristic using corners, stable edges, mobility and avoiding risky squares adjacent to empty corners.
- Hard: minimax with alpha-beta pruning and move ordering, deeper search as budget permits.
- Impossible: strongest practical search for this browser/server deployment, using iterative deepening, alpha-beta, transposition hashing and a phase-aware evaluation. Bound worker time/nodes and use Worker Threads if computation risks blocking the event loop. “Impossible” means strongest practical configured bot, not literally unbeatable.

All levels must use only the public board state and must submit an ordinary legal placement action through the same validator. Bot search must stop when its state version is superseded.

## 6. Phaser UI

Create `apps/web/src/features/games/othello/`. Render a clear 8×8 board with row/column coordinates, legible black/white discs, legal-move markers for the current player, last-move highlight, active-turn banner, score and remaining empty cells, player seats and move/pass history. Animate disc flips briefly and avoid overlong effects. Give each square an accessible label and provide keyboard focus/navigation so game actions are not canvas-only. On phone, keep all 64 squares large enough for reliable touch and move the history into a collapsible panel.

Only accept a move visually once the server confirms it. On state conflict or reconnect, reload the latest public state. Include sound/mute controls and reduced-motion behaviour.

## 7. Rulebook

Provide complete Othello instructions: objective, board coordinates, initial four discs, legal bracket rule, all eight directions, flipping multiple lines, mandatory pass, end conditions, score/draw, and at least two original annotated SVG examples (one legal flip and one illegal non-bracketing move). The rulebook must exactly match the engine's starting orientation and coordinate convention.

## 8. Tests

Test initial position and opening legal moves; all eight directions; one- and multi-disc flips; multiple-direction flips; edge and corner cases; illegal empty/occupied/out-of-bounds/non-bracketing moves; forced pass; no voluntary pass; double pass/end; full board; score and draw; both colour turn order; bot legality and strategic levels; action idempotency; stale state version; wrong player/spectator action; reconnect; and 2-client play. Use known-position fixtures and property tests to ensure no non-bracketed disc flips. Run complete lint, Vitest, production build and Playwright/multi-client tests. Register as available only after all checks pass.
