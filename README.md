<div align="center">

<img src="frontend/public/favicon.svg" width="76" alt="AASIOM logo" />

# AASIOM Command OS

**The office operating system for the Deputy Municipal Commissioner, Zone II (BMC).**
One desk for every appointment, visitor and commitment. Humans approve everything.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-3-06B6D4?logo=tailwindcss&logoColor=white)
![Node](https://img.shields.io/badge/Node-20+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Tests](https://img.shields.io/badge/API_tests-51_passing-22C55E)
![Data](https://img.shields.io/badge/data-synthetic_only-F59E0B)

<br />

<img src="docs/screenshots/today.png" alt="Executive Today screen" width="100%" />

</div>

---

## ✨ What it is

A full-stack implementation of the **SRS v1.1** for AASIOM Command OS. The frontend covers all **62 screens** in the screen map. The backend implements every endpoint in the [API contract](docs/BACKEND_API_CONTRACT.md) and **enforces every rule on the server**.

| | |
|---|---|
| 🗓️ **Executive desk** | Today, Decide queue, calendar with focus blocks, morning briefing, Peace Mode, absence and delegation |
| 🧑‍💼 **PA command centre** | Request inbox, live visitor queue with wait estimates, follow-up board with weekly nudge caps, drafts and outbox, silent whisper |
| 🛂 **Reception & kiosk** | Fast walk-in registration, tokens, right-desk routing, offline tokens, a Marathi/English self-service kiosk |
| ✅ **Commitment ledger** | Every instruction tracked to verified closure, using a server-enforced task state machine |
| 🏛️ **Governance OS** | Zone and ward exceptions, statutory and legal tracking, emergency mode, dak, inspections, Participate Mumbai CSR pipeline |
| 🤖 **AI assistant** | Grounded, cited answers; voice-to-task; minutes extraction; drafting. A server-side gateway with Groq → Gemini → Mistral fallback. Refuses sanction, sign and enforcement intents. |
| 🔐 **Security by design** | Role-based access for 13 roles, a SHA-256 hash-chained audit ledger, approval records, and a separate encrypted Private app |
| 🌏 **Built for the office** | English · मराठी · हिन्दी, dark mode, 200% text, voice read-out, keyboard shortcuts, `Ctrl+K` command palette |

## 🚀 Quick start

Requires **Node.js 20+**.

```bash
git clone https://github.com/dineshsaininit/operating_system_new.git
cd operating_system_new
npm run setup      # installs frontend + backend, creates the env files
npm run dev        # starts both together
```

Open **http://localhost:5173** and sign in with a username and password (see [Sign-in and passwords](#sign-in-and-passwords)). `backend/.env` from `npm run setup` turns on demo mode, so the demo password is printed in the backend output. The **Connected** pill in the top bar shows that the frontend is talking to the backend.

> **AI features:** add your keys to `backend/.env` (`GROQ_API_KEY`, `GOOGLE_API_KEY`, `MISTRAL_API_KEY`). Keys live **only on the server** and never reach the browser.

| Command (repo root) | What it does |
|---|---|
| `npm run setup` | Install both apps and create `backend/.env` and `frontend/.env.local` |
| `npm run dev` | Backend on `:8000` and frontend on `:5173`, with labelled output |
| `npm run demo` | Demo day: build the UI and serve app + API in demo mode on one port (`:8000`), works offline |
| `npm test` | Run the backend integration tests |
| `npm run typecheck` | Type-check both apps |
| `npm run build` then `npm start` | Single-port production mode: the backend serves the built UI on `:8000` (`VITE_API_BASE_URL` defaults to `/api`) |
| `npm run seed` | Reset the backend's synthetic dataset (passwords are kept) |
| `npm run set-password -- <username>` | Set an account's password (hidden prompt or stdin, at least 12 characters) |

## Demo day (offline)

Once `npm run setup` has been done (the only step that needs internet), on the demo laptop:

```bash
npm run demo
```

This builds the frontend with `VITE_API_BASE_URL=/api`, starts the backend with `DEMO_MODE=true`, and serves everything on one port. The server prints:

- the address for the laptop: `http://localhost:8000`
- the addresses phones on the same Wi-Fi can open, e.g. `http://192.168.1.20:8000` (allow port 8000 in the laptop firewall if a phone cannot connect)
- the demo password, and the demo usernames

Nothing is loaded from the internet: the fonts (Inter, JetBrains Mono, Noto Sans Devanagari) are bundled from `@fontsource`. Over plain http on the office network the session cookie is sent without `Secure` so phones can sign in; over https it is `Secure` (see `COOKIE_SECURE` in [backend/README.md](backend/README.md)). Use `PORT=9000 npm run demo` for another port. Each start loads fresh sample data into `backend/data/demo`, because its dates are relative to the moment it is created; `npm run demo -- --keep` keeps the changes made last time.

## Sign-in and passwords

Sign-in is username + password. The role always comes from the account on the server; the browser cannot choose it. Usernames are named by job (defined once in [`frontend/src/config/accounts.ts`](frontend/src/config/accounts.ts)):

| Username | Account (synthetic) | Role |
|---|---|---|
| `dmc` | Deputy Municipal Commissioner, Zone II | ROLE-01 |
| `pa` | PA to DMC | ROLE-02 |
| `office-admin` | Office Administrator | ROLE-03 |
| `reception` | Reception | ROLE-04 |
| `ae-ward3` | Assistant Engineer, Ward W3 | ROLE-05 |
| `ee-roads` | Executive Engineer, Roads | ROLE-06 |
| `pm-coord` | Participate Mumbai Coordinator | ROLE-07 |
| `sysadmin` | System Administrator (BMC IT) | ROLE-08 |
| `support` | Support Engineer | ROLE-09 |
| `auditor` | Security Auditor | ROLE-10 |
| `private` | Personal Environment Owner (separate Private app) | ROLE-11 |
| `je-ward1` | Junior Engineer, Ward W1 — **deactivated, can never sign in** | ROLE-05 |

- **Demo mode** (`DEMO_MODE=true`): every seeded account uses the shared demo password `DEMO_PASSWORD`. If it is not set, a readable one is generated at first start, kept in `backend/data/demo-password.txt` (mode 0600, gitignored) and printed when the server starts. A change to `DEMO_PASSWORD` takes effect at the next restart. The sign-in page lists the demo accounts by job title; clicking one fills in the username only.
- **Outside demo mode** no account has a password until an administrator runs `npm run set-password -- <username>` on the server. The password is read from a hidden prompt (or the first line of stdin), never from the command line. Setting a password ends that user's existing sessions. An account's own password also replaces the demo password in demo mode.
- Passwords are stored as scrypt hashes with a per-user random salt in `backend/data/credentials.json` (mode 0600), separate from `official.json` and `private.json`. No route returns them, and a demo reset keeps them.
- Wrong password, unknown username and deactivated account all get the same answer. Repeated failures lock the username, or the client address, for 15 minutes (`429` with `Retry-After`).
- The frontend built **without** a server (`VITE_ALLOW_MOCK_BUILD=true`, empty `VITE_API_BASE_URL`) is a screen preview: it accepts a demo username with any non-empty password and says so on the sign-in page.

## ☁️ Deploy to Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/dineshsaininit/operating_system_new)

One web service, using [`render.yaml`](render.yaml): the backend serves the built UI and the API from one HTTPS URL. During setup Render asks for `DEMO_PASSWORD`, `GROQ_API_KEY`, `GOOGLE_API_KEY` and `MISTRAL_API_KEY`. Set `DEMO_PASSWORD` (at least 12 characters): it is the password of every demo account, and without it a new one would be generated, visible only in the Render logs, on every deploy. To change it, edit it in the dashboard and restart the service. The AI keys are optional, and the app falls back to plain record search without them. On the free plan the service sleeps after 15 minutes idle (the first visit takes about a minute), and the synthetic data resets on each restart or redeploy.

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Browser["🖥️ Browser — frontend/ (React + Vite)"]
    UI["62 screens<br/>role-aware navigation"]
    API["services/api.ts<br/>single data layer"]
    MOCK[("In-browser mock<br/>demo mode")]
    UI --> API
    API -. "VITE_API_BASE_URL empty" .-> MOCK
  end

  subgraph Server["⚙️ backend/ (Express 5 + TypeScript)"]
    AUTH["Sessions + RBAC<br/>allow(...roles)"]
    RULES["Domain rules<br/>BR-011 · BR-013 · BR-049"]
    AUDIT[("Audit ledger<br/>SHA-256 hash chain")]
    OFF[("official.json")]
    GW["AI gateway<br/>/ai/chat"]
    PRIV["Private service<br/>separate sessions"]
    PSTORE[("private.json")]
    AUTH --> RULES --> OFF
    RULES --> AUDIT
    PRIV --> PSTORE
  end

  LLM["☁️ Groq → Gemini → Mistral"]

  API -- "/api (Vite proxy)" --> AUTH
  API -- "/api/private" --> PRIV
  GW --> LLM
  AUTH --> GW
```

- **One data seam.** Every screen reads and writes through `frontend/src/services/api.ts`. With `VITE_API_BASE_URL=/api` it talks to the backend; with it empty, the same UI runs entirely in the browser on synthetic data.
- **Shared types.** The backend imports `frontend/src/types`, so both sides use one data contract.
- **The server is the authority.** UI role checks are only for convenience. The backend re-checks every permission and rule, and audits denials.

## 📸 Screens

| | |
|:---:|:---:|
| <img src="docs/screenshots/signin.png" alt="Sign-in" /> **Sign-in** (older screenshot: now username and password) | <img src="docs/screenshots/today-dark.png" alt="Today in dark mode" /> **Today:** dark mode |
| <img src="docs/screenshots/decide.png" alt="Decide queue" /> **Decide:** approvals with read-back | <img src="docs/screenshots/ask-ai.png" alt="AI assistant" /> **Ask:** cited AI answers via the server gateway |
| <img src="docs/screenshots/pa-console.png" alt="PA console" /> **PA console:** queue, whisper, follow-ups | <img src="docs/screenshots/queue.png" alt="Queue management" /> **Queue:** wait estimates, reorder with reason |
| <img src="docs/screenshots/insights.png" alt="Insights" /> **Insights:** baseline metrics | <img src="docs/screenshots/zone.png" alt="Zone dashboard" /> **Zone dashboard:** exceptions by ward |
| <img src="docs/screenshots/audit.png" alt="Audit ledger" /> **Audit:** hash-chained ledger | <img src="docs/screenshots/kiosk.png" alt="Kiosk" /> **Kiosk:** Marathi self check-in |

<p align="center"><img src="docs/screenshots/mobile-today.png" alt="Mobile Today" width="280" /><br /><b>Mobile:</b> the executive's four-tab phone layout</p>

## 📁 Repository layout

```
operating_system_new/
├─ frontend/          React + TypeScript + Vite app (all 62 screens)      → frontend/README.md
├─ backend/           Express 5 API — RBAC, rules, audit, AI gateway      → backend/README.md
├─ docs/
│  ├─ BACKEND_API_CONTRACT.md   endpoint contract between the two
│  └─ screenshots/
├─ scripts/           dev launcher (runs both) + first-run env setup
└─ package.json       root commands
```

## 🛡️ Rules enforced on the server

Task state machine (BR-011) · weekly nudge cap (BR-013) · reserved categories need the executive · absence without a delegation record holds, never routes (BR-049) · an approval record for every approval · only approved drafts can be sent · SMS blocked without an approved sender ID · Restricted documents for ROLE-01 only · CSR execution needs an approval reference · Private data fully isolated · **no AI or system account can approve anything.** See [backend/README.md](backend/README.md#how-the-contracts-server-side-rules-are-enforced) for details.

## ⚠️ Synthetic data only

Every name, ward and figure in this repository is fictional. Under the SRS (BR-048, Gate 0), **no real BMC, visitor or officer data** may enter any environment until written institutional authorization exists. This project is a final planning draft pending founder and stakeholder approval.

<div align="center"><sub>Built by the AASIOM Command OS team · frontend and backend developed together</sub></div>
