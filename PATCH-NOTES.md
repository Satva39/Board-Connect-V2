# BoardConnect fixes — December 28, 2026

This ZIP contains only changed files. Extract it over the existing `BoardConnect` project folder and allow Windows to replace the matching files.

## Fixes included

1. Database migrations explicitly load `.migrationrc.json`, use `src/db/migrations`, and select `SOCKET_ADAPTER_DATABASE_URL` (the direct Neon connection) rather than the pooled `DATABASE_URL`.
2. Vite and the React plugin are aligned on Vite 8 / plugin-react 6, and Tailwind's Vite integration is upgraded to a release with Vite 8 support. A root npm override prevents a second Vite major from being hoisted into the workspace.
3. The Playwright script rebuilds before E2E testing and starts a fresh preview server on port 4175, avoiding stale servers on 4173. The tests now assert the actual hero button semantics and exercise the password visibility toggle.
4. The public game catalogue route is registered before the authenticated game routes, fixing the observed 401 response for `/api/games/catalog`.
5. The Express rate-limit import uses its named export, removing the deprecation warning.
6. The Create Room hook dependency warning is fixed.
7. Phaser is dynamically imported only on the play screen so it is not included in the initial website bundle.

## Apply and reinstall

From the project root in PowerShell, stop running dev servers, then remove old installed packages and the old lockfile so npm can build one consistent dependency tree:

```powershell
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force apps/web/node_modules -ErrorAction SilentlyContinue
Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue
npm install
```

Keep your existing `.env` file. Do not put credentials into this ZIP or commit `.env`. Confirm `SOCKET_ADAPTER_DATABASE_URL` is the direct Neon URL (the hostname must not contain `-pooler`) and `DATABASE_URL` is the pooled URL. Both must point to the same Neon database.

Then run:

```powershell
npm run db:migrate
npm run lint
npm test
npm run build
npm run test:e2e
npm run dev
```

`npm run test:e2e` runs a fresh production build before launching the Playwright preview server.
