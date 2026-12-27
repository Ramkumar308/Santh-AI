# SanthAI — Produce Market Vendor Intelligence Platform

![CI](https://github.com/OWNER/REPO/actions/workflows/ci.yml/badge.svg)

SanthAI (`v1.2.0`) is an offline-first Progressive Web App (PWA) for informal produce vendors in Tamil Nadu mandis. It combines daily stock tracking, single exponential smoothing demand forecasts, Agmarknet wholesale price comparisons, ResQ surplus markdown clearance, and a digital Khata credit ledger—with Tamil/English voice parsing and optional AI tools.

> **Demo GIF placeholder:** Add a short screen recording at `screenshots/demo.gif` and update the link below.
> ![SanthAI Demo](screenshots/demo.gif)

---

## Project Status (Consistent Across Docs)

| Metric | Value | Notes |
| :--- | :--- | :--- |
| **Version** | `1.2.0` | Matches `package.json` and `SECURITY.md` |
| **Review 1 Completion** | **37%** | See [`REVIEW_1_REPORT.md`](REVIEW_1_REPORT.md) |
| **Automated Tests** | **132 / 132 passing** | 10 suites (unit, snapshot/cache, 200 seeded fuzz invariants, E2E day & 14-day SES backtest, mocked WhatsApp webhook) |
| **Price Data Mode** | Live Agmarknet or Reference Snapshot | Controlled by `AGMARKNET_API_KEY`; UI shows real `arrival_date` and stale warning (`>2 days`) |
| **AI Auth / Rate Limit** | Rate-limited (`30/min/IP`) + optional auth | `REQUIRE_AUTH` defaults to `false`; set `true` with `FIREBASE_API_KEY` |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables and add your keys
cp .env.example .env

# 3. Start full-stack dev server (Express + Vite + /live-ws on port 3000)
npm run dev

# 4. Run type-check and Mandi Lab tests
npm run lint
npm test          # Full 10-suite report (132/132)
npm run test:fast # Compact summary + failures only
npm run test:json # Structured JSON output for CI
npm test -- --suite=fuzz

# 5. Build for production
npm run build
```

---

## Architecture Overview

```
Browser (React 19 + Vite PWA)
  ├── Offline-first localStorage / IndexedDB cache
  ├── Firebase Auth (Google Sign-In) + Cloud Firestore sync (users/{uid}/**)
  ├── Public-read ResQ marketplace (resq_lots + messages, signed-in writes)
  └── REST / WebSocket calls → Express Server (server.ts, port 3000)
        ├── /api/mandi-prices       Daily cached Agmarknet proxy (falls back to dated snapshot)
        ├── /api/gemini/*           Rate-limited Gemini routes (optional Firebase ID token auth)
        ├── /api/generate-video     Rate-limited Veo video job starter (optional auth)
        ├── /live-ws                WebSocket bridge (2 MB maxPayload, max sessions/IP, optional auth)
        ├── /api/whatsapp/webhook   Opt-in WhatsApp Cloud API webhook (WHATSAPP_ENABLED=false default)
        └── /api/workspace/*        Authenticated Cloud SQL (PostgreSQL) sync routes
```

---

## Documentation Index

Detailed technical docs live under `/docs`:

- [`docs/DETAILED_GUIDE.md`](docs/DETAILED_GUIDE.md) — Full project guide, modules, and background (split from the original README)
- [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) — REST & WebSocket endpoint reference
- [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) — Firestore & relational schema documentation
- [`docs/ERROR_BOUNDARIES_AND_FAULT_TOLERANCE.md`](docs/ERROR_BOUNDARIES_AND_FAULT_TOLERANCE.md) — Recovery ladder & fault handling
- [`docs/UNIT_TESTING.md`](docs/UNIT_TESTING.md) — Deterministic test suite breakdown
- [`docs/WHATSAPP_SETUP.md`](docs/WHATSAPP_SETUP.md) — Opt-in Meta WhatsApp Cloud API webhook setup guide
- [`SECURITY.md`](SECURITY.md) — Honest threat model, data visibility, and vulnerability reporting
- [`REVIEW_1_REPORT.md`](REVIEW_1_REPORT.md) — Review 1 progress report and rubric evidence

---

## License

Released under the [MIT License](LICENSE).
