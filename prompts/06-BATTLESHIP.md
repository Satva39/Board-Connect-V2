# Implementation prompt — Battleship for BoardConnect

Act as a senior browser strategy-game and multiplayer server engineer. Implement **only Battleship** in the existing BoardConnect project.

## 1. Inspect project first

Inspect the full uploaded BoardConnect ZIP if provided. If no ZIP is attached, inspect the exact BoardConnect GitHub repository URL supplied; never invent a URL. If neither source is available, ask for the repository URL before editing. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, shared game catalogue/contracts, server registry, room/game services and tests. Keep all platform logic and existing games unchanged.

## 2. Fixed requirements

- Game id: `battleship`.
- Players: 2–4.
- Two-player mode: classic head-to-head duel.
- Three- or four-player mode: free-for-all, each player has their own private fleet and takes a turn selecting one active opponent to target. If you find a strong reason not to support three-player free-for-all, document it and support exactly 2 or 4 while updating shared validation deliberately; do not silently allow an unplayable seat count.
- Modes: real players, mixed human/bots, or one human host with bot opponents.
- Bots: Easy, Medium, Hard, Impossible.
- Use JavaScript/JSX only, React + Phaser 4, Node/Express/Socket.IO, and Neon PostgreSQL only.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. BoardConnect ruleset v1.0

Use an original 10×10 grid per player. Use generic, abstract ship tokens (not real-world vessel technical specifications). Each fleet contains five pieces with lengths 5, 4, 3, 3 and 2 cells. Each ship occupies a straight horizontal or vertical segment; ships cannot overlap or extend outside the board. Ships may touch unless the host explicitly enables a tested no-touch variant. Each player privately arranges their own fleet before the battle begins.

Default flow:

1. All players submit a complete valid fleet placement; the server verifies it and locks the placement once the round begins.
2. Turn order follows seat order. On a turn, the player chooses an active opponent and one coordinate on that opponent's grid.
3. The server checks the cell has not already been targeted by that player, resolves hit/miss, marks a ship sunk when all its cells are hit, and publishes only the attacker's shot result plus the defender's public hit/miss marker. Do not reveal any untouched ship cell or full fleet.
4. In 3–4 player free-for-all, a player is eliminated when all their ship cells have been hit. Their remaining turn is skipped. The last non-eliminated player wins. In a 2-player match, the player who sinks the opponent's last ship wins.
5. If all active targets are eliminated, finish immediately. No real-world weapons, ammunition or ship specifications are part of this game; it is an abstract grid-and-token strategy game.
6. A player may not target themselves, an eliminated player, or a cell already targeted by that attacker. Define clearly whether each player has a separate shot history per opponent (default yes).
7. Fleet positions are private per owner. A public replay may reveal the completed match board only after the match ends, if the host setting allows it; default reveal after completion is on.

Store ship templates, board size, ruleset version and settings in canonical state. The 2–4 players selection and turn order must work with real players and bot seats.

## 4. Server engine and information security

Create `apps/server/src/games/battleship/engine.js` plus grid/placement/shot helpers and register the engine. The server owns all fleets, hit state, shot history, elimination, turn order and winner. Clients submit place-ship intents or a target coordinate. The server must validate fleet placement (complete fleet, correct lengths, bounds, orientation, no overlap), active actor, target opponent, coordinate, repeat targeting and match status.

Build viewer-specific public state: a player may see their own fleet and damage, their own shots/results against each opponent, and opponents' publicly revealed hit/miss markers. They must not see opponents' unhit ship locations. Spectators must see only public state before match end. Do not include the canonical hidden state in any REST or Socket.IO event. Bot code runs on the server and must use the same information as a human, except it may inspect its own fleet.

## 5. Bot levels

- Easy: choose legal untried target cells using a simple random pattern.
- Medium: use a checkerboard/search pattern and follow up adjacent to confirmed hits.
- Hard: maintain probability density over remaining legal ship placements and use hit clusters to infer orientation/continuation.
- Impossible: best practical probability-based search, target selection and opponent modelling using only public evidence and the bot's own board. Never inspect hidden enemy locations; no cheating.

Ensure each bot action is valid and does not repeat a previous shot. Keep calculations bounded; use Worker Threads if probability search is expensive. Do not let a bot delay indefinitely.

## 6. Phaser board and UX

Create `apps/web/src/features/games/battleship/`. Show two grids for a 2-player match: player's own fleet/damage and target grid. For free-for-all, provide an opponent selector and separate shot history/board for each target. Create touch-friendly ship placement with rotate controls, drag/drop and keyboard alternatives; show invalid placement reason. Display player turn order, eliminated state, ship status (not hidden positions), hit/miss feedback, sunk message, shot log and sound/mute control. Use original illustrative ship icons/tokens and grid art; do not use copied commercial board images. Do not add real weapon details or real-world tactical content.

Make layout work on phones and tablets. Keep enemy unhit cells visually identical. Only render hit/miss after server confirmation. Reconnect must restore the exact own fleet plus public attack state.

## 7. Rulebook

Write full guide for 2-player duel and 3–4 player free-for-all: board dimensions, fleet sizes, legal placement, turn/target selection, hit/miss/sunk, repeat shot handling, elimination, winning, private information and replay visibility. Include original 10×10 grid diagrams and ship-placement examples.

## 8. Tests

Test fleet length and cell counts; every boundary; horizontal/vertical placement; overlap rejection; touch setting; incomplete fleets; private fleet visibility; public hit/miss visibility; target history per opponent; repeat shots; hit, miss, sunk, elimination, player skip, 2-player win, 3–4 player FFA winner, all eliminated edge case, reconnect, spectator view, bot legality and difficulty, forged player/coordinate, out-of-turn action, duplicate action ID and stale version. Include multi-client Socket.IO and responsive Playwright tests. Run all lint, Vitest, build and relevant browser suites. Mark available only after all required tests pass.
