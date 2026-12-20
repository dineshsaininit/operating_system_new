# BOSS v2 baseline record

First team task from the BOSS System v2 master plan (20 Dec 2026, Weeks 1-2): pin the release, inventory the routes, and record a clean synthetic build. Synthetic data only. No production, no deployment.

## Pinned revision

| Item | Value |
|---|---|
| Branch | main |
| Revision | `86427350030b781634400a5cec65b2b772ad9030` (2026-11-08, "Add Render deployment (render.yaml) as a single web service") |
| `git archive --format=zip` SHA-256 | `d64a7c3e1185b8c1506140fd4be46680fc8e661b383bb0c93d997cacaa3097e4` |
| Tracked files | 93 (the plan's review counted 93) |
| TypeScript files, excluding tests | 58 (the plan's review counted 58) |

The planning package has no SHA-256 for the reviewed source archive, so this revision is matched by file counts only. Compare against the reviewed archive hash before merging further work.

## Clean build (20 Dec 2026)

Disposable container, Node 22.24.0, npm 10.9.9, `npm ci --ignore-scripts` from the committed lockfiles, no `.env`, no AI keys, data directory in `/tmp`.

| Step | Result |
|---|---|
| Install, backend and frontend, install scripts disabled | Pass |
| Packages declaring install scripts | esbuild (0.23.1 backend, 0.21.5 frontend), fsevents 2.3.3 (macOS only). Build works without running them. |
| `tsc --noEmit`, backend | Pass |
| `tsc --noEmit`, frontend | Pass |
| `vite build` with `VITE_API_BASE_URL=/api` | Pass |
| Backend integration tests | 27 of 27 pass, 11 suites |
| `npm audit`, backend | 2 moderate (esbuild via tsx) |
| `npm audit`, frontend | 1 critical (vite), 4 high (react-router-dom, react-router, @remix-run/router, postcss), 1 moderate (esbuild) |
| Mobile browser trial | Not run yet |

## Route inventory

[`route-inventory.csv`](route-inventory.csv) lists every static route declaration in `backend/src`: file, line, method, full route and allowed roles. There are 115 declarations in source (116 endpoints, because one loop declares approve and reject). The plan's review counted 110; reconcile against `contracts/Existing_routes.md` from the planning package.

The `purpose`, `owner` and `migration_disposition` columns are empty on purpose. Fill them in with the route owners; do not move source between domains in bulk.

| File | Declarations |
|---|---|
| src/app.ts | 2 |
| src/routes/front.ts | 32 |
| src/routes/work.ts | 31 |
| src/routes/office.ts | 36 source (37 endpoints) |
| src/routes/ai.ts | 2 |
| src/routes/private.ts | 12 |

## Demo assumptions found

These block any real data and are addressed separately:

1. `POST /api/auth/sign-in` accepts a role with no credential.
2. JSON file stores, reseeded on start; `DEMO_MODE` defaults to true and enables `POST /api/demo/reset`.
3. External AI fallback (Groq, Gemini, Mistral) with office records sent in the prompt, built in the browser from mock data.
4. The private service runs in the office process, and private sign-in reads the official users table.
5. Private family events write Busy blocks into the official calendar.
6. `POST /api/private/vault/:id/files` stores file names on the server.
7. An empty `VITE_API_BASE_URL` builds an in-browser mock app with no production guard.
8. `render.yaml` auto-deploys main.
