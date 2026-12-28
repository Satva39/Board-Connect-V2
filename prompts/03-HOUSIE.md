# Implementation prompt — Housie (Tambola) for BoardConnect

Act as a senior multiplayer party-game engineer. Implement **only Housie** in the existing BoardConnect project. This is a free, casual social number game. It must not contain gambling or monetary mechanics.

## 1. Inspect the exact project first

Inspect the complete uploaded BoardConnect ZIP if supplied. If no ZIP is attached, inspect the exact GitHub repository URL provided by the user; do not guess it. If neither is available, ask for the repository URL before modifying anything. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, shared game metadata/contracts, registry, room and game services, and existing tests. Do not rebuild the platform.

## 2. Fixed requirements

- Game id: `housie`.
- Players: 2–10.
- Modes: real players, mixed players + bots, or one host playing with bots.
- Bot selection: Easy, Medium, Hard, Impossible. For Housie, the number draw is random and shared, so difficulty must not manipulate draw order or give a bot different numbers. It may affect only the bot's ticket-management/reaction timing; clearly explain that it does not change odds.
- JavaScript/JSX only; no TypeScript/TSX.
- React + Phaser 4 presentation; Node/Express/Socket.IO authoritative game; Neon PostgreSQL only.
- Follow `docs/GAME_INTEGRATION_CONTRACT.md`.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. Non-monetary safety requirement — strict

Housie is an entertainment-only party game. There must be **no** entry fee, wager, betting, paid ticket, buy-in, cash prize, redeemable reward, cash-out, payment integration or real-money balance. Tickets are generated free for participants. Winning rewards may only be non-transferable, in-game badges or profile statistics with no monetary value. Do not add links or UI that direct players to paid Housie/Tambola activities. Add an explicit “Free social game — no money or prizes” note in the room's game information and rulebook.

## 4. Housie ticket and call rules

Use a standard 90-number Housie/Tambola ticket layout:

- A ticket is 3 rows × 9 columns, containing 15 unique numbers and 12 blank cells.
- Each row contains exactly 5 numbers and 4 blanks.
- Each column contains 1–3 numbers.
- Column ranges are: 1–9, 10–19, 20–29, 30–39, 40–49, 50–59, 60–69, 70–79, 80–90.
- Values increase from top to bottom within each column. Generate valid unique tickets with a deterministic test seed path and a server-side secure random path for production.
- A match has a server-maintained pool 1–90. Each number is called once, without replacement. The client cannot submit or influence the next number.
- Host may choose manual call or a documented auto-call interval. The server owns the timer and call sequence. Include a pause/resume state for host interruptions and persist the next-call deadline.
- Players mark tickets automatically when a number is called, while still making the called number and ticket marks visually clear. The browser must not be able to invent a called number.

Default winning claims:
1. Early Five: first five marked cells on a ticket.
2. Top Line: every number in the top row has been called.
3. Middle Line: every number in the middle row has been called.
4. Bottom Line: every number in the bottom row has been called.
5. Four Corners: first and last number on the top and bottom rows have been called (only if the ticket has those positions; validate by its four outer occupied cells).
6. Full House: all 15 ticket numbers have been called.

Expose optional claims through host settings only if fully implemented. Default v1.0 claims are the six above. Clearly describe the four-corner interpretation in the guide. Multiple tickets per person may be offered as a room setting (default one; maximum three); all tickets must be generated and assigned server-side before the first call.

Claim validation is authoritative. A player submits only `{ type: 'CLAIM', ticketId, claimType }`. The server checks that the player owns the ticket and all required numbers have already been called. Invalid claims must not stop the game. Serialize claim handling in the server action transaction; the first valid claim accepted by the database wins that claim category. If two claims arrive at almost the same time, the committed server order is the tie-breaker. The game ends when Full House is awarded or the host ends the session. Keep the called sequence and claim log for replay.

## 5. Server engine

Create `apps/server/src/games/housie/engine.js` and focused ticket/claim/call helpers. Register `housie` in `apps/server/src/games/registerGames.js`.

`createInitialState` must include ruleset version, tickets, ticket ownership, initial number pool, called numbers, claim winners, call mode, interval/deadline, host identity, status and player records. Keep the internal state on the server. `getPublicState` should send each viewer their own ticket(s), the public called number/history, public claim winners, player names and timers. Never send other players' full tickets unless the product's spectator rules intentionally make them public after the match.

Server actions should include start, call next number (manual mode), pause, resume, claim, and host end. Validate host-only actions. Auto-call scheduling must be safe across multiple backend instances: use persisted deadlines and a database lock/transaction; do not run competing in-memory timers that can call duplicate numbers. A repeated `clientActionId` must not duplicate a call or claim.

## 6. Bots

Bots receive tickets and public calls just like participants. Mark called values automatically. A bot may submit a valid claim when its ticket completes a pattern. Difficulty only changes a small configurable response delay/auto-claim style; it must not change ticket quality, number outcomes, or probability. Bot claims pass through the same claim validator.

## 7. Visual UI

Build `apps/web/src/features/games/housie/` using Phaser 4 and React. Render a readable ticket grid with clear blanks and marked cells, 1–90 number board/called-number history, claim buttons/status, remaining participants, host call/pause controls, timer/auto-call setting and sound/mute. On phones, show ticket and number history as accessible tabs or stacked panels; never make tiny unreadable 9-column ticket cells. Provide an accessible HTML ticket representation for screen readers and keyboard. Use original illustrations and number-board art; no copied commercial ticket graphics.

Only show a claim as won when accepted by the server. Disable duplicate claims while pending, show clear validation feedback, and recover from network interruption using the last persisted state.

## 8. Rulebook

Write a complete Housie rulebook with the non-monetary disclaimer, ticket-generation diagram, column ranges, number-calling flow, all default claims, Four Corners definition, multiple-ticket setting, host controls, valid/invalid claim examples, tie handling, match end, reconnect and fairness notes. Include an original ticket diagram and original 1–90 board illustration.

## 9. Tests

Test generated ticket shape and uniqueness across many seeds; all column ranges; per-row five-number condition; column ordering; no repeated calls; number pool exhaustion; manual and scheduled calls; pause/resume; timer recovery; each claim type with both valid and invalid cases; ticket ownership; duplicate and simultaneous claim handling; multiple tickets; host-only actions; bot fairness; reconnect; 2–10 seats; no monetary fields or money-related action types. Run the complete lint, Vitest, Vite build and Playwright suites. Keep `housie` unavailable until all required tests pass. Report changed files and any unrun checks.
