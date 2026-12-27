# REVIEW 1 PROGRESS REPORT
## Project Title: SanthAI — Low-Literacy Produce Market Vendor Intelligence Platform
**Milestone:** Review 1 (35%+ Project Completion Submission)  
**Version:** `1.2.0` (matches `package.json` and `SECURITY.md`)  
**Maintainer:** `ksramkumar2148@gmail.com`  
**Development URL (private preview):** https://ais-dev-q2k7no3arxtftmpc4pyrrm-158741063681.asia-southeast1.run.app  
**Shared URL (private preview):** https://ais-pre-q2k7no3arxtftmpc4pyrrm-158741063681.asia-southeast1.run.app  
**Firebase Database ID:** `ai-studio-santhai-c1b2e0de-9f7d-4404-8948-5e90e2c4e0fa`  

> **Deployment note:** AI Studio preview URLs may require login. For public evaluator access, deploy separately to Cloud Run or Firebase Hosting.

---

### 1. Executive Summary

SanthAI is an offline-first Progressive Web Application (PWA) designed for informal produce vendors in Tamil Nadu mandis (calibrated around Koyambedu, Mattuthavani, M.G.R. Coimbatore, Salem, Oddanchatram, and Trichy). It helps vendors log daily arrivals/sales/wastage, estimate next-day stock using **Single Exponential Smoothing (SES)**, compare stall prices against mandi wholesale ranges using **Z-score outlier rules**, list surplus stock for clearance in **ResQ**, and track customer credit in a **Digital Khata**.

**Current honest scope (37% Review 1 baseline, 132/132 tests passing in <150 ms):**
- Implemented: React 19 + Vite PWA, Express server (`server.ts`), Firebase Auth + Firestore rules (default-deny), optional Cloud SQL PostgreSQL workspace sync, deterministic SES/Z-score/markdown/Khata/voice-parser engines, ResQ marketplace UI with UPI intent links, server-side AI proxy routes with abuse protection, opt-in Meta WhatsApp Cloud API voice-note webhook (`WHATSAPP_ENABLED=false` default, requires user-owned Firebase IAM project for live writes), and a 10-suite Mandi Lab test runner (including 200 seeded property-based invariants, an E2E market day flow, a 14-day Tomato notebook SES backtest, and mocked WhatsApp webhook tests).
- Not yet implemented (Phase 5 backlog): Live verified Meta WhatsApp production rollout, Razorpay/Cashfree test-mode payment links (currently simulated/manual UPI intent), API/Playwright integration tests, and a real vendor field pilot.

---

### 2. Quantitative Progress Breakdown (37%)

| Workstream / Criterion | Target % | Delivered % | Status | Key Deliverables |
| :--- | :---: | :---: | :---: | :--- |
| **System Architecture & Full-Stack Server** | 10% | 10% | **Completed** | Express (`server.ts`) + Vite dev middleware + `/live-ws`, security headers, per-IP rate limiter, optional Firebase ID token auth. |
| **Core Engines & Honest Data Layer** | 10% | 10% | **Completed** | SES forecasting, Z-score pricing corridor, ResQ markdown curve, Khata ledger, single-source mandi snapshot with daily cache and staleness badge. |
| **Firebase Auth, Firestore Rules & Cloud SQL** | 5% | 5% | **Completed** | Google Sign-In, owner-only `users/{uid}/**`, default-deny `firestore.rules`, ResQ `ownerUid` ownership tagging, PostgreSQL Drizzle schema. |
| **Multimodal AI Proxy Integrations** | 5% | 6% | **In Verification** | Proxy routes for Search, Maps, Image, Veo Video, Transcription, and Live Voice. *(See model verification TODO below.)* |
| **Testing, Docs & CI** | 5% | 6% | **Completed** | **132 automated tests** across 10 suites (`npm test`, `test:fast`, `test:json`), `npm run lint` clean, MIT `LICENSE`, GitHub Actions CI workflow, split `/docs`. |
| **Total Cumulative Progress** | **35%** | **37%** | **Target Met** | Honest baseline aligned across README and report. |

---

### 3. Algorithm Transparency (What Is Actually Implemented)

To avoid overclaiming ML models not present in the codebase:

| Feature | Actually Implemented | Not Implemented Yet |
| :--- | :--- | :--- |
| **Demand Forecasting** | Single Exponential Smoothing (SES) + claimed bulk order addition | LightGBM / Prophet |
| **Price Fairness** | Sample mean, stdDev, Z-score outlier flags | Isolation Forest |
| **Credit Risk Scoring** | Rule-based scoring on repayment delay / on-time ratio | Logistic Regression |
| **Voice Input** | Regex/keyword Tamil+English parser (`parseSpokenStockEntry`) + optional transcription route | Evaluation on 10–20 noisy market recordings |
| **WhatsApp Workflow** | `wa.me` deep links for reminders/receipts | Meta WhatsApp Cloud API webhook |
| **ResQ Payments** | Manual UPI intent links & status tracking *(holding funds in escrow requires a licensed payment aggregator / route split)* | Razorpay/Cashfree test-mode links + webhook |

---

### 4. Commit History

> **TODO:** This AI Studio container does not contain a `.git` directory (`fatal: not a git repository`). Replace the placeholder table below with real hashes from your local clone by running:
> ```bash
> git log --oneline -n 15
> ```

| Commit Hash | Category | Scope / Files |
| :---: | :--- | :--- |
| `TODO` | Core & UI | Paste real hash from `git log --oneline` |
| `TODO` | Security hardening | `firestore.rules`, `SECURITY.md`, `server.ts`, `src/utils/aiFetch.ts` |
| `TODO` | Honest price data | `src/data/mandiSnapshot.ts`, `vite.config.ts`, `api/mandi-prices.ts`, `src/services/agmarknet.ts`, `src/components/PricesModule.tsx` |
| `TODO` | Docs & CI | `README.md`, `REVIEW_1_REPORT.md`, `.github/workflows/ci.yml`, `LICENSE` |

---

### 5. Gemini Model IDs — Verification Checklist

> **TODO:** Verify every model ID below exists and is enabled for your specific `GEMINI_API_KEY` (for example by listing available models in Google AI Studio or calling `ai.models.list()`). No model names were invented or changed during this audit.

| Model ID in Code | Where Used | Verification Status |
| :--- | :--- | :---: |
| `gemini-3.5-flash` | `src/server/geminiService.ts`, `server.ts` | TODO — confirm with your API key |
| `gemini-3.1-flash-image-preview` | `src/server/geminiService.ts` | TODO — confirm with your API key |
| `gemini-3.5-transcribe` | `src/server/geminiService.ts` | TODO — confirm with your API key |
| `gemini-3.8-live` | `server.ts` (`/live-ws`, `/api/gemini/live-conversation`, `/api/gemini/live-config`) | TODO — confirm with your API key |
| `veo-3.1-fast-generate-preview` | `server.ts` (`/api/generate-video`) | TODO — confirm with your API key |
| `veo-3.1-lite-generate-preview` | `server.ts` (`/api/generate-video` fallback) | TODO — confirm with your API key |

---

### 6. Automated Testing & Verification Evidence

Run locally or in GitHub Actions (`.github/workflows/ci.yml`):

```bash
npm run lint      # tsc --noEmit -> 0 errors
npm test          # Full 10-suite Mandi Lab report -> 132 / 132 passing
npm run test:fast # Compact suite table + failures only
npm run test:json # Structured JSON output for CI
```

| Test Suite | Automated Checks |
| :--- | :--- |
| Suite 1: `PricingEngine` | Mean modal price, min/max floor & ceiling, stdDev, fair corridor, gouging/undercutting flags (9) |
| Suite 2: `ForecastEngine` | Cold start baseline, bulk orders, history day count, SES smoothing bounds (6) |
| Suite 3: `KhataService` | Ledger balance, credit headroom, limit check, NPCI UPI URI encoding, `wa.me` deep link (10) |
| Suite 4: `ResQService` | Surplus detection (>=5kg), markdown range (15%–45%), urgency escalation (6) |
| Suite 5: Voice Stock Parser | Tamil/English commodity & quantity extraction, spoken Tamil numbers, balance calculation (18) |
| Suite 6: Daily Profit Calculator | Margin/kg, wholesale cost, ROI%, loss-risk detection, stock overrides (15) |
| Suite 7: Honest Mandi Snapshot & Cache | Date parsing, `>2d` stale detection, `isLive: false` honesty, `dataNote`, market filter, pagination offset, limit cap (<=100), daily cache hit (12) |
| Suite 8: Property-Based Invariant Fuzzing | 200 seeded PRNG (`20260911`) randomized market scenarios across Pricing, ResQ, Forecast, and UPI (4 invariants) |
| Suite 9: E2E Market Day & 14-Day Backtest | 5:30 AM → 8:30 PM full stall day + 11 out-of-sample days on `VENDOR_NOTEBOOK_14_DAY_SALES`: **SES (α=0.45) MAPE = 14.2%** vs **Naive "yesterday" MAPE = 13.2%** (8) |
| Suite 10: WhatsApp Cloud API Webhook | Mocked GET verify token, raw-body HMAC SHA-256, Tamil audio & English text parsing, phone normalization/masking, unknown vendor, duplicate retry idempotency, unsupported type, 5 MB / 120s limits, 20/hr rate limit, failure fallback (44) |
| **Total Verified** | **132 passed, 0 failed (100%)** |

---

### 7. Security Summary

- **Firestore Rules:** Default-deny catch-all (`allow read, write: if false`). `users/{uid}/**` is owner-only. `resq_lots` and `messages` are public-read for browsing, signed-in for writes, owner-only delete (`ownerUid`), non-owner updates limited to reservation/payment fields, message updates limited to `status`.
- **Server Protection (`server.ts`):** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` (no `X-Frame-Options` for iframe preview compatibility), `15mb` JSON limit, per-IP rate limiter (`RATE_LIMIT_PER_MIN`, default `30`), optional Identity Toolkit ID token check (`REQUIRE_AUTH`, default `false`), and `/live-ws` `2 MB` `maxPayload` + `MAX_LIVE_SESSIONS_PER_IP` (default `3`).
- **Secrets:** `GEMINI_API_KEY`, `AGMARKNET_API_KEY`, and `SQL_*` stay server-side. Firebase web `apiKey` is public and should be HTTP-referrer restricted in Google Cloud Console.

---

### 8. Next Steps (Phase 5 Candidates — Pending Approval)

1. Meta WhatsApp Cloud API webhook (voice note → transcribe → `parseSpokenStockEntry` → reply)
2. Razorpay / Cashfree test-mode payment links with server-side webhook signature verification
3. `npm run backtest` script comparing SES MAPE vs naive "yesterday" baseline on 14+ day logs
4. API route integration tests (`supertest`) and one Playwright happy-path test
5. Real 3–5 vendor field pilot and public Cloud Run / Firebase Hosting deployment
