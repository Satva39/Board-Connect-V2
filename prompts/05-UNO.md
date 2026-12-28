# Implementation prompt — UNO-compatible card game for BoardConnect

Act as a senior multiplayer card-game engineer. Implement **UNO** in the existing BoardConnect platform without rebuilding shared platform features.

## 1. Source inspection

Inspect the full uploaded BoardConnect ZIP if attached. If there is no ZIP, inspect the exact GitHub repository URL provided by the user; never guess the URL. If neither is available, ask for the repository URL before editing. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, shared catalogue/contracts, server game registry and action/room services, and existing tests. Work on the latest full project state.

## 2. Fixed requirements

- Game id: `uno`.
- Players: 2–8.
- Modes: real-player only, mixed humans/bots, and one human vs bots.
- Bots: Easy, Medium, Hard, Impossible.
- JavaScript/JSX only; no TypeScript/TSX.
- React controls + Phaser 4 card-table rendering/animations; authoritative Node/Express/Socket.IO rules; Neon PostgreSQL only.
- Reuse shared room, authentication, save/reconnect, action IDs and state versions.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. Trademark and asset boundary

“UNO” is a trademark. Create an original BoardConnect implementation intended to follow commonly known compatible card-game rules. Do not use an official logo, card artwork, packaging, screenshots, fonts, or copied rulebook wording. Use original card faces, backs, icons and layout. Add a small “Uno-compatible card game; not affiliated with or endorsed by the trademark owner” notice where appropriate. Do not imply official affiliation.

## 4. BoardConnect deck and ruleset v1.0

Use a 108-card classic deck:
- Four colours. Each colour has one zero, two copies of each number 1–9, two Skip, two Reverse and two Draw Two cards.
- Four Wild cards and four Wild Draw Four cards.
- Server shuffles the deck securely; the client never gets the draw-pile order or opponents' hands.

Default rules:

1. Deal seven cards to each player. Place one valid non-Wild card as the initial discard. If the first discard is an action card, resolve its opening effect according to a documented deterministic rule. Reshuffle/redeal if a valid opening card cannot be obtained without violating the rules.
2. A player may play one card matching the current colour, number or symbol. A Wild may be played at any time and chooses the next colour. A Wild Draw Four may be played only when the player has no card matching the current colour; a challenge is available to the next player.
3. If a player has no legal card, they draw one. If that drawn card is playable, they may play it immediately; otherwise their turn ends. If the drawn card is not played, it remains in their hand.
4. Skip makes the next player lose their turn. Reverse changes turn direction. With two players, Reverse acts as Skip. Draw Two makes the next player draw two cards and lose their turn. Draw penalties cannot be stacked in v1.0.
5. Wild Draw Four chooses a colour and makes the next player draw four and lose their turn unless they challenge. If challenged, the server checks the offender's hand as it existed at play time. If the offender had a card of the previous current colour, the challenge succeeds and the offender draws four; the challenger keeps their turn. If the offender had no matching-colour card, the challenge fails and the challenger draws six and loses their turn. Wild and Wild Draw Four cards do not count as matching a colour for this check.
6. When a player has one card after a play, they must declare UNO before the next player begins their turn. If they fail and another player catches them before the next player's turn has begun, the player draws two penalty cards. Do not permit a catch after the turn has advanced.
7. The first player to empty their hand wins. If their final card is a Draw Two or Wild Draw Four, resolve the required penalty first, then close the round. If the draw pile empties, shuffle the discard pile except its top card into a new draw pile. If no cards can be reshuffled, continue with a documented no-draw state and skip only when no legal action exists.
8. Default is one hand/round. Optionally provide a multi-round race-to-500 points setting only if thoroughly tested; default it off. For the single-round default, no extra scoring system is required.
9. No stacking, jump-in, 7–0 swapping or custom card types by default. If optional house rules are offered, they must be explicitly configured and tested for all players before match start.

Store a ruleset version and all setting values in the initial saved state. Rules must remain stable through reconnects.

## 5. Server engine and private information

Create `apps/server/src/games/uno/engine.js` and deck/turn helpers. Register `uno` in `apps/server/src/games/registerGames.js`.

The server must own deck order, hands, current colour, current top discard, direction, active player, UNO declaration/catch window, pending draw-four challenge, draw penalties, turn deadlines, winner and score. Use secure server-side shuffle/deal. Implement actions for play card, draw one, choose wild colour, challenge draw four, declare UNO, catch missed UNO, and any host-enabled settings before the round starts. Validate card ownership, current turn, match colour/number/symbol, challenge timing, and all penalties. A client may submit card id and intent only; never accept a card's value from client text.

`getPublicState({ state, viewer })` must return the viewer's own hand and only the number of cards in opponents' hands, plus public discard, active colour, turn direction, player order, public action history and challenge/UNO status. Never send opponent hands or the draw pile to any client, spectator or bot that is not entitled to see them. Reconnection must reconstruct the correct private view per viewer.

## 6. Bot strategy

All bot choices must be generated server-side and pass the same validator as human actions.
- Easy: select a legal playable card with a simple random/first-legal policy; choose colour based on hand counts.
- Medium: preserve useful action cards, choose a strong colour, avoid leaving a predictable high-penalty hand where possible.
- Hard: account for next-player hand size, action order, colour distribution, draw-four challenge probabilities, and endgame tempo.
- Impossible: strongest practical strategy/search within safe execution limits, using only information bots are allowed to know. Do not read opponents' private cards or future deck order.

A bot must correctly declare UNO, challenge only according to available knowledge, and never submit an illegal move. Bot difficulty must affect strategy, not server-dealt luck.

## 7. Frontend

Create `apps/web/src/features/games/uno/`. Build an attractive original card table with the player's cards at the bottom, opponents around the table, a central discard/draw pile, current colour indicator, turn timer/status, card count, UNO alert/catch controls, draw/challenge dialogs and action history. Make cards readable on phone and tablet; use horizontal scroll or a focused hand carousel without hiding the full hand count. Support click/tap and keyboard controls. Animate only after authoritative confirmation, show invalid move reasons clearly, and add mute/sound controls using Howler with reduced-motion support.

The server response is canonical. A player should not be able to see another player's hand by manipulating React state, devtools or a Socket.IO payload. Render an individual public state view returned for that user.

## 8. Rulebook

Write complete Uno-compatible instructions: deck composition, deal, legal matches, wilds, all action cards, Draw Four restriction and challenge, drawing, UNO declaration/catch penalty, deck reshuffle, winning, two-player Reverse rule, default-off house rules and worked examples. Use original drawn card examples. Include the trademark/non-affiliation notice.

## 9. Tests

Test deck counts (108), correct colour/card multiplicities, shuffle/deal uniqueness, opening discard, all legal/illegal matches, every action card, two-player Reverse, multiple-player Reverse, draw-one/play-drawn, draw pile reshuffle, Draw Four valid/invalid challenge, challenge timing, UNO declaration/catch timing, missed UNO penalty, ending on Draw Two/Wild Draw Four, winner, all private-state visibility cases, bot legality and difficulty, out-of-turn/forged card ids, action idempotency, stale versions, reconnect on another device, 2–8 seats and mobile UI. Test the non-affiliation branding and ensure no official copyrighted art/text is bundled. Run complete lint, Vitest, production build and Playwright/multi-client tests. Register `uno` as available only after all checks pass.
