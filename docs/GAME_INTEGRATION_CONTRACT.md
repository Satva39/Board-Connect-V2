# Game integration contract

This contract is mandatory for every game-specific implementation chat. Read it before modifying code.

## Non-negotiable boundaries

1. Use JavaScript ES modules and JSX only. Never create `.ts`, `.tsx`, or TypeScript configuration.
2. Neon PostgreSQL is the only database. Reuse the existing Express, Socket.IO, sessions, migrations, room lifecycle and persistence services.
3. Do not rebuild authentication, profiles, room codes, invitations, dashboard, room membership, reconnect, or platform navigation.
4. Implement only the assigned game. Do not change another game's rules or module.
5. Do not report a game as playable until its server engine, Phaser view, bots, rulebook, reconnect handling and tests are integrated.
6. Keep the server authoritative. Client state is a visual projection, never the source of truth.

## Server engine location and registration

Create the assigned engine in a game-specific directory under `apps/server/src/games/<gameId>/`. Add an import and `registerGameEngine('<gameId>', engine)` call to `apps/server/src/games/registerGames.js`.

The engine must implement these methods:

```js
{
  id: 'the_catalog_id',
  available: true,
  createInitialState({ room, members }) {
    // Return canonical state including currentTurnMemberId (a room_members.id).
  },
  getPublicState({ state, viewer }) {
    // Return only what this viewer is allowed to know.
  },
  validateAndApplyAction({ state, action, actor, room, members }) {
    // Return either { ok: false, errorCode, message }
    // or { ok: true, nextState, currentTurnMemberId, currentTurnUserId, isComplete }.
    // nextState.currentTurnMemberId must identify the next room_members.id unless complete.
  },
  getBotAction({ state, bot, room, members }) {
    // Return one legal action; do not mutate state.
  }
}
```

`validateAndApplyAction` must be deterministic for a given state/action unless the rule explicitly uses server-side randomness. Random values (dice, shuffled decks, called numbers) must be generated on the server. Use a cryptographically secure random source or a documented, testable random abstraction. Never trust random values supplied by the browser.

`registerGameEngine` in `apps/server/src/games/registry.js` checks the core methods. If the game needs additional hooks, document and test them; do not silently bypass the shared action service.

## State and action requirements

- Keep canonical state JSON-serializable; avoid class instances, functions, browser objects and circular structures.
- Include a game schema/version field so future migrations can understand stored matches.
- Every match state must store `currentTurnMemberId`, the `room_members.id` for the seat whose turn it is. On completion it may be `null`. Every accepted action changes state version by one. The shared service persists `state`, `public_state`, `current_turn_user_id`, completion status and action log atomically.
- The browser sends `roomId`, a new `clientActionId` UUID, `expectedVersion`, and a game-specific `action` object.
- Submit through `socket.emit('game:action', payload, callback)` or `POST /api/games/:roomId/actions`. Handle `STATE_VERSION_CONFLICT` by retrieving `/api/games/:roomId/state` and rendering the fresh public state.
- Never accept a client-declared dice result, deck order, winner, score, legal move, ship location, hidden card, Housie number call, or bot decision.
- Use idempotent actions so a retry after a network interruption cannot apply the same move twice.
- Ensure each viewer receives their own sanitized state where hidden information exists. `getPublicState({ state, viewer })` is called separately for each player; never broadcast one player's private view or the full internal state to everyone.
- Persist enough data for a player to reconnect on a different device. A socket reconnect must call `room:join` and restore the latest saved state.

## Frontend location and Phaser requirements

Implement the assigned React/Phaser board under `apps/web/src/features/games/<gameId>/`. Use React for surrounding controls and Phaser 4 for board rendering, animations, pieces and pointer interactions. Add the game module to the shared view registry (created/maintained by that integration) instead of hard-coding game-specific logic into room pages.

The game view receives a `room`, current `publicState`, player identity, socket/action callback and connection status. It must:

- Be usable on phone, tablet and desktop. Reflow controls without making the board tiny or hiding essential actions.
- Provide clear turn indication, legal actions, feedback, scores, player seats and connection/reconnect status.
- Include accessible HTML controls for important actions; do not make every action available only through canvas hit targets.
- Scale the Phaser canvas with the available space. Clean up the Phaser instance, event handlers, sounds and timers on unmount.
- Respect reduced-motion preferences and provide a mute/sound control.
- Never render private game information in an opponent's view.

## Bots

The shared backend already runs a bot-turn coordinator after a match starts, after a human move, and after a player reconnects. It reads `current_turn_member_id` from the saved session, calls the registered engine's `getBotAction`, and submits the returned action through the same server validation and persistence path as a human move. It uses a PostgreSQL advisory lock per room so two API instances do not move the same bot simultaneously. The coordinator runs at most 32 consecutive bot actions in one pass; normal turn rules should return control to a human or complete the match.

Every engine must set `initialState.currentTurnMemberId` and update `nextState.currentTurnMemberId` on every action. This value is the `room_members.id` of the current seat, whether human or bot. Return `currentTurnMemberId` from `validateAndApplyAction` as well if convenient. `getBotAction` receives `{ state, bot, room, members }` and must return a single game-specific action object or null. The browser must never request or submit a bot move.

Support Easy, Medium, Hard and Impossible. Difficulty must change observable decision strength, not merely add random delay. Each bot action must be checked by the same server-side rules engine as a human action. The client cannot request the bot to skip legality checks. Use Worker Threads only if search/calculation materially blocks the event loop. A bot must not receive hidden information that the game rules do not permit a human player to know. “Impossible” means the strongest practical policy for this build, not a promise that it never loses.

## Rulebook

Complete `apps/web/src/pages/RulebookPage.jsx` or the game's rulebook data module so it contains:

1. Objective and player count.
2. Components and setup.
3. Turn sequence and legal actions.
4. All special actions, scoring, edge cases and tie conditions.
5. End-of-game and winning criteria.
6. Bot difficulty explanation where useful.
7. At least two original diagrams or illustrated examples when a board/turn layout can benefit from them. Create diagrams as project SVG/Canvas assets; do not copy proprietary board art, branded assets, screenshots or instruction-book illustrations.

The written guide must exactly match the server rules and settings. Distinguish default rules from optional house rules. If the real-world game has multiple editions/variants, define a clearly named BoardConnect ruleset and explain the selected defaults rather than claiming every version follows them.

## Tests required before marking playable

- Unit tests for every legal and illegal rule path, including edge cases.
- Tests for turn progression, scoring, game completion and draw/tie cases.
- Tests for all hidden-information boundaries.
- Bot tests at all four difficulties verifying legal actions and sensible strategy.
- API/service tests proving forged or out-of-turn actions are rejected.
- Duplicate client action ID and stale state-version tests.
- Reconnect test proving the latest persisted state is restored.
- Responsive browser tests and a real multi-client Socket.IO test.
- Run formatting, lint, full Vitest suite, production web build and relevant Playwright tests.

## Git/project workflow

First inspect the full uploaded current-project ZIP. If no ZIP is attached, inspect the exact GitHub repository URL supplied by the user; do not guess a repository URL. If neither is available, ask for the repository URL before editing. Read `README.md`, this contract, `docs/ARCHITECTURE.md`, the game catalogue, shared contracts, server registry, room/game services, and existing tests. Make focused changes in the existing project. Do not recreate the monorepo or replace working files wholesale.

At completion, report exact changed files, migrations, tests and checks. Provide a ZIP containing only added/changed files if requested. List any test that could not run and why. Keep the project deployable and do not include secrets or `.env` files.
