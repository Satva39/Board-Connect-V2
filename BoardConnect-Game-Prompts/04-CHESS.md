# Implementation prompt — Chess for BoardConnect

Act as a senior chess-rules engineer and browser-game developer. Implement **only Chess** in the existing BoardConnect platform. Build a complete, fair multiplayer chess experience with tested legal moves and four bot levels.

## 1. Inspect project before editing

Inspect the full uploaded BoardConnect ZIP if present. Otherwise inspect the exact GitHub repository URL provided; do not guess the repository. If neither is available, ask for the repository URL before editing. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, shared contracts/catalogue, game registry, room/game services and tests. Preserve the platform and other games.

## 2. Fixed requirements

- Game id: `chess`.
- Exactly 2 players: White and Black.
- Modes: real-vs-real, one human vs bot, and spectator support where the platform permits it. A chess room should not allow two bots with no human host unless the room mode is explicitly adjusted by product policy.
- Difficulty: Easy, Medium, Hard, Impossible.
- Use JavaScript and JSX only; no TypeScript or TSX.
- React + Phaser 4 board and animations; Node/Express/Socket.IO authoritative game; Neon PostgreSQL only.
- Use the shared room, action-version, idempotency, session and reconnect systems.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. Chess rules

Use a well-maintained JavaScript chess rules library such as `chess.js` for authoritative legal-move generation and rule adjudication. Add it as a dependency only after inspecting the repository and documenting the chosen version. Do not reimplement chess legality incompletely.

Implement standard chess rules:

- Standard 8×8 starting position, coordinates and piece movement.
- Legal move validation, check, checkmate and stalemate.
- Castling, including all restrictions on king/rook movement, occupied path, check and attacked squares.
- En passant with the correct one-move availability window.
- Pawn promotion to queen, rook, bishop or knight, with a clear promotion selection UI.
- Draw by stalemate, dead/insufficient material, threefold repetition and the 50-move claim rule. Also implement automatic draw rules where the selected ruleset/library supports them (fivefold repetition and 75-move rule), documenting the exact claim/automatic distinction.
- Resignation, draw offer/accept/decline and timeout where clocks are enabled.
- Prevent moving into check; a king is never captured.

Default BoardConnect time control should be configurable at room creation: untimed casual play, 10+0, 10+5 or 15+10. Default to 10+0. Store remaining milliseconds and the active clock timestamp in canonical state; calculate elapsed time from server timestamps, never a client clock. Define how disconnect/rejoin affects clocks (clock continues by default; an optional host pause is available only before the match begins, not as an exploit during play).

Store canonical FEN after every accepted move and PGN-like move history for review. Include repetition tracking necessary to verify draw claims. A player may claim a draw only when the rule conditions are satisfied. Never accept a client-asserted checkmate/draw result.

## 4. Server engine and bot engine

Create `apps/server/src/games/chess/engine.js` and chess-clock/notation helpers. Register the engine under `chess`.

The server validates the active colour, source/target squares, promotion choice, current version, clock, legal move and end-state. The client sends an attempted move (`from`, `to`, optional promotion), not a claimed result. The server derives SAN/UCI/FEN, check status, legal move list if needed, clocks, draw state and winner. Return only public board state; both players can see all pieces. Avoid exposing bot search internals in public state.

For bots, use a compatible Stockfish engine build in a Worker Thread or worker process so analysis cannot block Express/Socket.IO. Respect Stockfish licensing and include the correct license/notice for any binary or wasm assets packaged. Do not download executables at runtime without an explicit safe deployment plan. Use the same legal moves and information as human players.

Difficulty levels must be observable:
- Easy: low search depth/skill, simple evaluation and occasional non-forced suboptimal moves, but always legal.
- Medium: moderate search and reasonable tactical awareness.
- Hard: deeper tactical search, stronger time allocation and fewer blunders.
- Impossible: strongest practical permitted engine configuration/search budget for the deployment. Never claim that it is literally unbeatable.

Configure maximum search time/nodes so one bot cannot monopolize server resources. Add cancellation when the match state changes or the player disconnects. Bot moves must pass through the authoritative action validation/persistence path.

## 5. React/Phaser interface

Create `apps/web/src/features/games/chess/`. Provide:

- Responsive, high-contrast 8×8 board with algebraic coordinates.
- White/Black seats, captured-piece tray, active clock, move list, current turn, check/checkmate/draw state.
- Selected-piece highlights, legal target markers, last-move highlight and check highlight.
- Drag-and-drop and click-to-move support, including keyboard-accessible move selection.
- Promotion dialog, draw offer and resignation confirmation.
- Optional move sound via Howler, mute control and reduced-motion support.
- Spectator read-only mode, with no controls that can send moves.

On mobile, maintain legible square targets and put moves/captured pieces in a collapsible panel. Never apply an optimistic move as canonical: animate a tentative move only while pending, then accept/revert based on the server response. On state conflict, reload authoritative FEN/history/clocks.

## 6. Rulebook

Write complete chess instructions covering setup, pieces and movement, all special moves, check/checkmate, stalemate, draw claims/automatic draws, clocks and timeouts, promotion, resignation, draw offers and online reconnect. Create original SVG diagrams for castling, en passant, promotion and check. Avoid copying proprietary diagrams or explanatory text.

## 7. Tests and release criteria

Use known legal-position fixtures and tests from the selected chess library. Test all piece movement, pinned pieces, castling on both sides and every disqualifier, en passant expiry, all promotions, check evasions, checkmate, stalemate, repetition, insufficient material, 50/75 move rules, timeout, draw offer, resign, invalid/out-of-turn moves, clocks under reconnect, FEN/notation correctness, bot difficulty/resource limits, worker cancellation, hidden session access, duplicate action id and stale version. Include Playwright and two-client Socket.IO tests. Run full lint, Vitest, Vite build, and all game/API tests. Do not mark Chess available until these tests pass. Include engine notices/licenses in the repo.
