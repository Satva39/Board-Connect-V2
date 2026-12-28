# BoardConnect

BoardConnect is a JavaScript-only multiplayer board-game platform foundation. It includes the shared website, authentication, profiles, room management, invitations, bot seats, real-time transport, saved-match infrastructure, rulebook framework and deployment configuration for eight planned games.

**Important:** the platform foundation is implemented, but the eight playable game engines are intentionally not included yet. Each game has an independent implementation prompt in [`prompts/`](./prompts/). The lobby will only allow a match to start after that game's server rules engine has been integrated and registered.

## Technology

- **Runtime:** Node.js 26 LTS; JavaScript ES modules and JSX only. No TypeScript or TSX.
- **Frontend:** React, Vite 8, React Router, Tailwind CSS, Radix UI, Lucide React, Motion, Zustand, TanStack Query, React Hook Form and Zod.
- **Game presentation:** Phaser 4, WebGL/Canvas, SVG and Howler.js.
- **Backend:** Express 5, Socket.IO and the Socket.IO PostgreSQL adapter.
- **Database:** Neon PostgreSQL only, using `pg`, node-pg-migrate, SQL transactions and JSONB.
- **Security:** Argon2id, Express Session, connect-pg-simple, HTTP-only cookies, Helmet, CORS, rate limiting and CSRF validation.
- **Quality:** Vitest, Playwright, Supertest, ESLint, Prettier and GitHub Actions.
- **Hosting:** Vercel (web), Render (API) and Neon (database).

## Requirements

- Node.js 26 or newer in the 26.x LTS line.
- npm 10 or newer.
- A Neon PostgreSQL project and connection string.

Check your local runtime with:

```bash
node --version
npm --version
```

## Install and run locally

1. Copy `apps/server/.env.example` to `apps/server/.env`. The server also accepts the root `.env` if you prefer to keep local environment settings there. Set `DATABASE_URL` to your Neon pooled connection string and `SOCKET_ADAPTER_DATABASE_URL` to the direct (non-pooled) connection string for the **same Neon database**. Replace `SESSION_SECRET` with a random value of at least 32 characters. Both URLs point to one Neon database; the direct URL is needed for PostgreSQL session features used by Socket.IO and coordination locks.
2. Install dependencies from the repository root:

```bash
npm install
```

3. Apply the database migration. `node-pg-migrate` should run using the direct URL; temporarily set `DATABASE_URL` to the direct connection string in the shell for this command, then restore the pooled URL for normal API operation:

```bash
npm run db:migrate
```

4. Start the website and API together:

```bash
npm run dev
```

The website runs at `http://localhost:5173` and the API at `http://localhost:4000`. Vite proxies `/api` and Socket.IO traffic to the local API.

## Production deployment

### Neon

Create one PostgreSQL database in Neon. Use its pooled connection string for `DATABASE_URL` and its direct (non-pooled) connection string for `SOCKET_ADAPTER_DATABASE_URL`. Both connection strings must target the same database. The migration command uses `SOCKET_ADAPTER_DATABASE_URL` automatically.

Run migrations before opening the new release to users:

```bash
npm run db:migrate
```

### Render API

The root [`render.yaml`](./render.yaml) defines the Node API service. Connect the GitHub repository to Render and provide:

- `DATABASE_URL`: Neon pooled connection string for ordinary API queries.
- `SOCKET_ADAPTER_DATABASE_URL`: direct (non-pooled; no `-pooler` suffix) connection string to the **same Neon database**. The Socket.IO Postgres adapter and session-level advisory locks require a persistent session.
- `WEB_ORIGIN`: exact deployed Vercel frontend origin, e.g. `https://boardconnect.example.com`.
- `SESSION_SECRET`: at least 32 random characters.
- `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=lax` for HTTPS.

The API reads Render's `PORT` environment value automatically. The migration command uses the direct Neon connection string (not the pooled `-pooler` endpoint); Neon documents that transaction pooling does not support `LISTEN`/`NOTIFY` or session advisory locks, which BoardConnect uses for cross-instance Socket.IO messages and safe bot/cleanup coordination. The direct URL is not a second database: it connects to the same Neon project and database. The room cleanup worker runs every 15 minutes and releases deleted room codes once their database-based 48-hour reservation has ended.

### Vercel frontend

Import the repository into Vercel. The supplied [`vercel.json`](./vercel.json) builds the `@boardconnect/web` workspace and rewrites client-side routes to `index.html`. Set:

- `VITE_API_BASE_URL`: the full Render API origin, without a trailing slash, e.g. `https://boardconnect-api.onrender.com`.

Use a custom domain arrangement under the same registrable domain for the frontend and API where possible (for example `play.example.com` and `api.example.com`). This is preferable for reliable secure cookie behaviour. Configure the Render `WEB_ORIGIN` to the exact browser origin, including scheme.

## Shared platform capabilities

- Registration and login with Argon2id password hashing and a show/hide password control.
- Server-side sessions stored in Neon PostgreSQL; HTTP-only cookie and CSRF protection.
- User dashboard and profile page.
- Eight-game catalogue with each game's player capacity and readiness status.
- Room modes: real players, mixed human/bot seats, or bot practice.
- Bot difficulty configuration: Easy, Medium, Hard and Impossible.
- Room creation, six-character code joining, invitation links, personal hide, leave and host-only delete-for-everyone.
- Deleted room codes are reserved for 48 hours using the PostgreSQL clock before cleanup releases them.
- Socket.IO room presence and authenticated reconnect/rejoin from persisted data.
- Versioned saved-match state and idempotent action log for future game engines.
- A Phaser mount point and a rulebook framework for each later game module.

## Room lifecycle meanings

- **Remove from my list:** hides that room from the current user's dashboard; it does not remove the seat or delete the room.
- **Leave room:** marks the user as having left; a former participant can rejoin using the room code while the room remains available.
- **Delete for everyone:** only the current host can close the room. All member seats are removed, and the code is reserved for 48 hours before being reusable.

## Game implementation prompts

Read [`prompts/00-HOW-TO-USE-THESE-PROMPTS.md`](./prompts/00-HOW-TO-USE-THESE-PROMPTS.md) first. Implement one game at a time using the latest complete project ZIP. Each game prompt requires inspecting this project and following [`docs/GAME_INTEGRATION_CONTRACT.md`](./docs/GAME_INTEGRATION_CONTRACT.md).

Recommended sequence:

1. Snake & Ladders
2. Othello
3. Chess
4. Ludo
5. UNO
6. Housie
7. Battleship
8. Business

## Quality checks

```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

The browser E2E script builds the current web app first, then launches its own isolated preview server on port 4175. Install its browser once with `npx playwright install chromium`.

## Current readiness

| Area | Status |
|---|---|
| Website structure and navigation | Implemented |
| Authentication and sessions | Implemented |
| Room lifecycle and invitations | Implemented |
| Socket.IO foundation and reconnect | Implemented |
| Saved-match/action persistence contracts | Implemented |
| Phaser mount point | Implemented; placeholder only |
| Rulebook framework | Implemented; each game's rules are pending |
| Eight playable games | Pending separate game prompts |
| Bot decision engines | Pending per-game implementations |

Never deploy a game as playable until its server rules, privacy boundaries, bots, rulebook and required tests have all been integrated.
