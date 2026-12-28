# Implementation prompt — Business for BoardConnect

Act as a senior digital board-game designer, economy-simulation engineer and multiplayer backend developer. Implement **only the Business board game** in the existing BoardConnect platform. Do not rebuild shared platform features.

## 1. Source inspection is mandatory

Inspect the entire uploaded project ZIP first if supplied. Otherwise inspect the exact BoardConnect GitHub repository URL supplied by the user; do not guess the URL. If neither source is provided, ask for it before editing. Read `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_INTEGRATION_CONTRACT.md`, the shared catalogue/contracts, game registry, room/game services and tests. Work on the latest project state and preserve all other games and platform services.

## 2. Fixed platform requirements

- Game id: `business`.
- Players: 2–8.
- Modes: real players, mixed humans and bots, or one human playing against bots.
- Bot levels: Easy, Medium, Hard and Impossible. Difficulty must affect negotiation, investment, auctions, risk evaluation and long-term strategy, not cheat or view hidden/private data.
- JavaScript/JSX only; no TypeScript or TSX.
- React + Phaser 4 client; Node/Express/Socket.IO authoritative rules; Neon PostgreSQL only.
- Use the existing rooms, sessions, action IDs, state versions, automatic saving and reconnect.

## Shared bot-turn integration requirement

Implement `getBotAction({ state, bot, room, members })` as part of the registered server engine. Set `initialState.currentTurnMemberId` to the starting `room_members.id`, and set `nextState.currentTurnMemberId` to the next seat's `room_members.id` after every accepted action (or `null` when the match ends). The shared BoardConnect backend automatically runs bot turns after the match starts, after a human action and after reconnect; never ask the browser to submit a bot action. Bot actions are passed through the same authoritative validation and Neon persistence as human actions. Follow the complete bot orchestration and turn-state requirements in `docs/GAME_INTEGRATION_CONTRACT.md`.

## 3. Ruleset interpretation

“Business” has multiple editions and local house-rule variations. Do not silently claim one regional or commercial edition is universal. Implement a clearly named **BoardConnect Business Ruleset v1.0**, explain all defaults in the rulebook, and expose only the optional settings that are fully implemented and tested. Design an original board, names, cards, artwork and wording. Do not reproduce another game's trademark, distinctive board layout, property names, cards, graphic assets or rulebook text. This is a free social board game: all currency is fictional game currency with no cash value, no cash-out, no entry fees, no betting and no real-money rewards.

## 4. Required playable rules

Create an original square-loop board with 40 spaces, a clear movement direction, start/finance square, purchasable districts, transport/service spaces, event spaces and fee spaces. Define every space in a single data file with a stable id, display name, category, purchase price, group, base rent and development cost where applicable. Do not scatter board data across UI components.

Default v1.0 mechanics:

1. Each player has one token, a starting balance of 1,500 BoardCoins (fictional, non-transferable outside the match), and a server-assigned seat/turn order.
2. A server-generated roll of two six-sided dice determines movement. A player moves clockwise. Passing or landing on Start grants 200 BoardCoins once per pass. A double grants a bonus roll; three consecutive doubles in one turn send the player to the designated “Rest Stop” and end the turn.
3. Landing on an unowned district gives the active player the option to buy it at printed price. If they decline, run a timed ascending auction open to all solvent active players; the server serializes bids and validates available funds.
4. Landing on an owned district charges rent using the space's rent table. Owning every district in a colour group grants a documented base-rent multiplier. If rent cannot be paid, the debtor must first sell developments and/or mortgage assets according to the rules, then pay the creditor or bank.
5. A complete colour group may be developed. Use three upgrade levels and a final landmark level; define the rent multiplier and cost at each level in the data. Development must be even across the group (no district may be more than one level above another), and a mortgaged property cannot be developed.
6. Mortgaging converts an asset to a fixed percentage of printed value, disables rent until redeemed, and marks the asset clearly. Redemption requires the mortgage value plus a documented redemption fee. No negative balance is allowed.
7. Support property trades between two players. A trade offer may contain properties and fictional BoardCoins. The server must lock the involved assets/amounts while a trade is pending, validate both players, expire offers, and commit the exchange atomically only after both accept. Either party may reject/cancel before completion.
8. Event spaces draw from an original set of short, balanced event effects (credit/debit, move, bonus or skip). Store event deck order on the server and do not reveal future cards. All wording and art must be original.
9. Bankruptcy occurs only after the player cannot satisfy a validated debt after permitted liquidation/mortgage actions. Transfer assets and remaining money to the creditor if the creditor is another player; otherwise return assets to the bank. Mark the participant out and advance turn safely.
10. Win when one solvent human/bot remains. Add a configurable round limit (default 60 full rounds); at the limit, rank remaining players by net worth (cash + asset book value + development value − debts), with a documented tie-break sequence. The server computes the winner.

Before implementation, produce a short internal rules matrix for every space category and economy transition. Add exhaustive tests for each. If a detail above is underdefined, make the least exploitable, easiest-to-explain default and document it; do not leave core behaviour ambiguous or unimplemented.

## 5. Server engine and transactional integrity

Implement `apps/server/src/games/business/engine.js` plus separate board/economy/trade helpers. Register `business` in `apps/server/src/games/registerGames.js`. `createInitialState` must include ruleset version, board version, initial cash, order, asset ownership, upgrades, bank inventory, event deck, current turn, timers and round. `validateAndApplyAction` must be the only path for dice, buy/decline, bids, development, mortgage, redemption, trades, paying rent, bankruptcy, end turn and claims.

The client may submit action intent only. Dice/event randomness, bids, money transfers, winner calculation and game status are server controlled. Use integer currency units; avoid floating-point money. Every compound action must update state in one shared-service transaction. Include duplicate-action protection and stale-version rejection. Add a bounded auction/trade expiry policy so a disconnected participant cannot freeze the room indefinitely. On reconnect, restore active offers and remaining timers from saved timestamps.

## 6. Bots

- Easy: follows legal simple purchases, protects a cash reserve and rarely initiates complex trades.
- Medium: evaluates rent exposure, group completion and basic development value.
- Hard: plans multi-turn acquisition/development, compares asset yield, uses trades and auctions strategically.
- Impossible: strongest feasible deterministic strategy/search for this build, using the same information and legal actions as humans. Do not promise invincibility.

Bot choices must go through the same engine validator. Use Worker Threads only for search that could block the main event loop. Bot actions must respect auction and trade timers.

## 7. Phaser UI

Create `apps/web/src/features/games/business/` with an original responsive 40-space board, distinct player tokens, asset ownership colours, player balance panels, bank/asset panels, property detail sheet, buy/decline flow, auction interface, trade composer/offer inbox, mortgage/development controls, event cards and a complete turn/action log. Provide a keyboard/touch-friendly alternative to selecting a tiny board square. Keep high-information panels organised with tabs/drawers on mobile. Show pending payments and assets without clutter. Add sound effects and mute toggle through Howler; support reduced motion.

Only update UI from server-confirmed state. The server owns the canonical cash, assets, bids, offers and turn. Never let the client animate a completed trade until the server confirms it.

## 8. Rulebook and testing

Write a complete BoardConnect Business Ruleset v1.0 guide: board categories, all spaces, starting funds, turn order, dice, purchase, auctions, rent, group ownership, development, even-building rule, events, trades, mortgage, debt, bankruptcy, end conditions, tie-breakers and worked examples. Add original board, property and transaction diagrams; do not use copied branded assets.

Test 2–8 seats; dice/turn/doubles; every space category; property purchase; auction expiry/tie ordering; rent; group multiplier; even upgrades; mortgage/redemption; invalid negative balance; trades with simultaneous acceptance; trade expiry; insolvency; bankruptcy transfer; round limit; net-worth tie-break; hidden event deck; forged and out-of-turn actions; bot legality at each difficulty; stale state versions; duplicate action IDs; reconnect during auction/trade/payment. Run full repository lint, Vitest, Vite production build and relevant multi-client Playwright/Socket.IO tests. Do not mark available until every requirement above works. Report every changed file, migration and test result.
