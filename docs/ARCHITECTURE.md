# BoardConnect architecture

## Product boundary

BoardConnect is one multiplayer platform with eight independently integrated games. The platform owns identity, profiles, room lifecycle, invitations, matchmaking modes, bot seats, persistence, reconnect, player statistics, rulebook navigation and deployment. Each game owns only its game-specific board, rules engine, presentation, bot strategy, game-specific settings and guide content.

The initial foundation intentionally does **not** ship playable rules for Snake & Ladders, Business, Housie, Chess, UNO, Battleship, Othello or Ludo. The game catalogue shows all eight, but the backend reports their engines as unavailable until their individual prompts are completed and integrated.

## Approved stack

- JavaScript ES modules and JSX only; no TypeScript or TSX.
- Frontend: React, Vite, React Router, Tailwind CSS, Radix UI, Lucide, Motion, Zustand, TanStack Query, React Hook Form and Zod.
- Game rendering: Phaser 4, WebGL/Canvas, SVG and Howler.js.
- Backend: Node.js 26 LTS, Express 5, Socket.IO, Socket.IO PostgreSQL adapter and Node worker threads for expensive bot calculations.
- Database: Neon PostgreSQL only. `pg`, `node-pg-migrate`, SQL transactions and JSONB.
- Security: Argon2id, Express Session, connect-pg-simple, HTTP-only cookies, Helmet, CORS, rate limiting and Zod validation.
- Testing: Vitest, Playwright, Supertest, Socket.IO client, ESLint and Prettier.
- Hosting: Vercel frontend, Render backend/cron and GitHub Actions.

## Runtime shape

```text
Browser
  React UI ───────── TanStack Query / REST ─────────┐
  Phaser board ───── Socket.IO client ──────────────┤
                                                    v
                                             Node / Express
                                                    |
                                     authenticated room service
                                                    |
                                       authoritative game engine
                                                    |
                                        Neon PostgreSQL only
                                      /        |           \
                                 sessions   room state   action log
                                                    |
                                  Socket.IO Postgres adapter
                              inter-instance broadcasts via LISTEN/NOTIFY
```

React owns menus and platform state. Phaser owns the visual board. The backend is authoritative: it validates all game actions, assigns a monotonically increasing state version, and commits the accepted action and resulting state in one PostgreSQL transaction. A browser never decides a winner or writes canonical game state.

## Room lifecycle

- `waiting`: invitees can join if the room has capacity.
- `in_progress`: only members already assigned to the room may reconnect; new players cannot join after the match begins.
- `completed`: the saved match can still be viewed by members.
- `deleted`: the room is closed to everyone and its room code is reserved until `code_reusable_at`.

A host's “remove from my list” action changes only that member's visibility to `hidden`; it does not remove the player from the table. “Leave room” changes the membership to `left`. If the host leaves, the earliest active human participant becomes host. If nobody remains, the host slot is cleared; a returning former participant can reclaim it when rejoining. “Delete for everyone” is a host-only operation and sets `code_reusable_at = now() + interval '48 hours'` using the database clock. A scheduled cleanup permanently deletes expired deleted-room rows, which releases their unique codes.

The cleanup process uses a PostgreSQL advisory lock so a Render Cron invocation and a local Node cron job cannot both perform the same cleanup simultaneously.

## Reconnect and persistence

The PostgreSQL adapter distributes Socket.IO broadcasts between service instances, but it is not relied on for connection-state recovery. The browser reconnects, authenticates through its session cookie, emits `room:join`, and the server rebuilds the permitted room view and last saved match from PostgreSQL. Every accepted game action is saved with an idempotency key (`clientActionId`) and a `stateVersion`. Retried actions with the same idempotency key do not apply twice.

## Scaling notes

The Postgres adapter uses PostgreSQL LISTEN/NOTIFY and an attachment table for larger/binary broadcasts. Its official documentation states that it does not support Socket.IO connection-state recovery and that HTTP long-polling needs sticky sessions across multiple server instances. See the official [Socket.IO Postgres adapter documentation](https://socket.io/docs/v4/postgres-adapter/). Start with a single Render API instance; when scaling horizontally, configure sticky sessions for polling or deliberately use WebSocket-only transport after testing supported client networks.

Use a pooled Neon connection (`DATABASE_URL`) for ordinary application queries and a direct, non-pooled connection (`SOCKET_ADAPTER_DATABASE_URL`) to the same Neon database for `LISTEN`/`NOTIFY` and session-level advisory locks. Neon's transaction-mode pooler does not support those session-bound operations. This is one Neon database with two connection endpoints, not two databases. Neon is the sole persistent datastore. Do not add Redis, MongoDB, Firebase, Supabase, SQLite or a second database without an explicit architectural change from the project owner.

## Security boundaries

- Passwords are hashed with Argon2id; password hashes are never sent to the browser.
- Sessions are server-side in PostgreSQL and use HTTP-only cookies.
- State-changing HTTP requests require a synchronizer CSRF token.
- Socket connections are authenticated using the same Express session.
- Room membership is checked server-side on every room read, reconnect and action.
- Game rules and bot decisions run on the server. Private information (for example hidden cards or Battleship fleet locations) must be removed from the public state before it is broadcast.
- Room IDs, user IDs and client action IDs are validated; rate limiting and request-size limits apply.

## Environment and deployment

- Frontend build output: `apps/web/dist`.
- Backend entry point: `apps/server/src/server.js`.
- Apply database migrations with `npm run db:migrate --workspace @boardconnect/server` before first use.
- The Vercel SPA must rewrite application routes to `/index.html`.
- Render must expose its assigned `PORT`; the API reads it automatically.
- Prefer custom frontend/API subdomains under the same registrable domain (for example, `play.example.com` and `api.example.com`) so secure `SameSite=Lax` cookies work. Configure exact `WEB_ORIGIN`, `COOKIE_SECURE=true` in production. `SameSite=None` requires `Secure` and may be affected by browser third-party-cookie policies.
