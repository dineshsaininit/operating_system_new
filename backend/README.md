# AASIOM Command OS — Backend

Implements every endpoint in [`../docs/BACKEND_API_CONTRACT.md`](../docs/BACKEND_API_CONTRACT.md) so the existing frontend runs against a real server instead of the in-browser mock. **Synthetic data only** (Gate 0).

Node 20+ · Express 5 · TypeScript (run with `tsx`, no build step) · JSON-file persistence · no native dependencies.

## Run it

From the **repo root** (recommended — starts backend and frontend together):

```bash
npm run setup     # installs both apps, creates backend/.env and frontend/.env.local
npm run dev       # backend → http://localhost:8000/api · frontend → http://localhost:5173
```

Backend only:

```bash
cd backend
npm install
npm run dev
```

Set `VITE_API_BASE_URL=/api` in `frontend/.env.local` to use the backend (Vite proxies `/api` → `localhost:8000`). Leave it empty to go back to the in-browser mock.

**Single-port option:** run `npm run build` at the repo root, then `npm start`. The backend also serves `frontend/dist/` at http://localhost:8000.

| Script | What it does |
|---|---|
| `npm run dev` | Start with auto-reload |
| `npm start` | Start without watching |
| `npm test` | Integration tests over HTTP covering every rule in contract §2, sign-in, lockout and the demo start |
| `npm run typecheck` | `tsc --noEmit` (shares `../frontend/src/types` with the frontend) |
| `npm run seed` | Wipe and reload the synthetic dataset (dates are relative to "now"). Passwords are kept. |
| `npm run set-password -- <username>` | Store a password (scrypt, per-user salt) in `data/credentials.json`. Hidden prompt, or first line of stdin; never argv; at least 12 characters. Ends that user's sessions, even while the server runs. |

## Configuration (`backend/.env`, all optional)

| Variable | Default | |
|---|---|---|
| `PORT` | `8000` | |
| `DATA_DIR` | `backend/data` | Where `official.json`, `private.json`, `credentials.json` and `demo-password.txt` live (gitignored; the last two mode 0600) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Origins allowed to call with credentials |
| `DEMO_MODE` | `false` | `true`: the seeded synthetic accounts sign in with the demo password, `GET /api/health` lists them, and `POST /api/demo/reset` exists. **Synthetic demo only.** `.env.example` turns it on. |
| `DEMO_PASSWORD` | — | Demo mode only: the shared password of the demo accounts. Unset: generated once into `data/demo-password.txt` and printed at start. Read at start, so a change needs a restart. |
| `AI_EXTERNAL_PROVIDERS` | `false` | `true` lets the AI gateway call Groq, Gemini and Mistral. Synthetic data only. |
| `SESSION_TTL_HOURS` | `12` | |
| `COOKIE_SECURE` | `auto` | `true`/`false` force the cookie's `Secure` flag. `auto`: in demo mode Secure only for https requests (so plain-http phones on the office Wi-Fi work; behind a proxy set `TRUST_PROXY`), outside demo mode always Secure. |
| `SIGNIN_MAX_FAILURES` | `5` | Failed sign-ins per username within the window before a lockout |
| `SIGNIN_MAX_FAILURES_PER_CLIENT` | `20` | Failed sign-ins per client address within the window before a lockout |
| `SIGNIN_WINDOW_SECONDS`, `SIGNIN_LOCK_SECONDS` | `900`, `900` | Counting window and lockout length (`429` + `Retry-After`) |
| `GROQ_API_KEY`, `GOOGLE_API_KEY`, `MISTRAL_API_KEY` | — | AI gateway keys: **server-side only** |
| `GROQ_MODEL`, `GEMINI_MODEL`, `MISTRAL_MODEL` | as in the frontend | |

## Layout

```
backend/src/
  index.ts        entry point            app.ts     middleware, routers, optional static dist/
  config.ts       env                    errors.ts  { message, details, referenceId } errors
  store.ts        two separate JSON stores (official / private), atomic writes
  seed.ts         synthetic dataset, generated from src/data/mockDb.ts
  audit.ts        SHA-256 hash-chained, append-only ledger + verification
  auth.ts         password sign-in + lockouts, sessions (Bearer or HttpOnly cookie), RBAC guard `allow(...roles)`
  credentials.ts  scrypt password store (credentials.json, 0600) and the demo password
  set-password.ts `npm run set-password -- <username>`
  domain.ts       task state machine, approvals (ENT-37), notifications, Decide helpers
  routes/front.ts   auth, dashboards, calendar, appointment requests, public, queue, visitors
  routes/work.ts    tasks, Decide, drafts, meetings, notifications, Peace Mode, absence
  routes/office.ts  records, documents, governance, admin, audit, ops, export
  routes/ai.ts      AI gateway POST /ai/chat, GET /ai/status
  routes/private.ts Private Wealth & Life service (separate store + sessions)
```

To move to a real database, replace `store.ts`. Routes only call `db()` / `save()`.

## How the contract's server-side rules are enforced

1. **RBAC on every route** via `allow(...)`, mirroring `frontend/src/config/navigation.ts`. Denials return `403` with a `referenceId` and are audited. Officers (ROLE-05/06) only see tasks in their ward or department; anything outside their scope returns `404`, so nothing leaks.
2. **Task state machine** BR-011: `TASK_TRANSITIONS` (`409` on invalid moves, which are also audited). A task can't leave draft without an owner and due date. Officers may only acknowledge, start and submit. Verification-required tasks close only after `verified`.
3. **Nudge cap** BR-013: `409` at the cap. Counters reset each ISO week.
4. **Reserved categories:** only ROLE-01 can approve or decline (`403` for the PA, who escalates instead).
5. **Absence without delegation** BR-049: PA approvals are held (`409`). Only ROLE-01 can start or end absence or record a delegation, so the PA can't authorise themselves.
6. **Every approval and rejection** writes an `ApprovalRecord` (`approvals` in the store) plus an audit event. Session-less, SYSTEM or AI actors are refused.
7. **Sends:** only `approved` drafts can be sent. SMS is blocked unless `config.smsSenderApproved` (the draft is marked `failed`).
8. **Audit ledger:** every write, approval, send, AI call, OFF/RES read and denial is recorded. `POST /audit/verify` recomputes every hash, so editing an old event is detected.
9. **RES documents:** readable only by ROLE-01. Other roles see a masked list entry and get `403`, and the denial is audited.
10. **CSR → Execution:** returns `422` without an approval reference.
11. **Private environment:** `private.json` holds its own data and its own session table. Official tokens get `401` on `/private/*`, and private tokens get `401` on official routes. No data crosses over: private events are never written to the official calendar.
12. **Synthetic data only.**

Additional behaviour:
- Declaring an emergency pauses the queue and sends an Interrupt to all official roles.
- Notifications carry a server-side audience, so reception never sees the executive's whispers.
- Public endpoints are rate-limited.
- Deactivating a user ends their sessions.

## Frontend changes (small, all in the data layer)

- `frontend/src/services/api.ts`
  - Stores the token after sign-in. Before this, only page reloads set it.
  - On `401`, returns to sign-in.
  - In real-backend mode, mirrors GET results into the local `db` object, so the command palette, Ask, briefing and config flags show server data.
  - Queue pause state follows the server.
- `frontend/src/services/ai.ts`: in real-backend mode, `aiChat()` calls `POST /ai/chat`, and keys stay on the server (contract §4).
- `frontend/src/data/mockDb.ts`: in real-backend mode, *Reset demo data* calls `POST /demo/reset`.
- `vite.config.ts`: `/api` proxy enabled. `.env.example` is documented.

With `VITE_API_BASE_URL` empty, the frontend behaves exactly as before.

## Known limits / next steps

- Sign-in is username + password (scrypt, lockouts, audited; see the root README). MFA/passkey and device binding are still to do.
- Failed-attempt counters are kept in memory, so a restart clears lockouts.
- Public OTP isn't verified server-side, because the UI doesn't send an OTP yet.
- Uploads (documents, evidence, vault) store metadata only. No multipart, malware scan or ciphertext blobs yet.
- Break-glass requests are recorded and notified, but there is no approve endpoint in the contract yet.
- The private service runs in the same process for the demo. In production, deploy `routes/private.ts` separately with its own identity provider and keys.
