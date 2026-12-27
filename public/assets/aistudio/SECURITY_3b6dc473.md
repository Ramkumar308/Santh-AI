# Security Policy — SanthAI Platform

## Supported Versions

SanthAI follows semantic versioning for its produce vendor intelligence application, client encryption layers, and offline ledger systems.

| Version | Status | Security Update Policy |
| :--- | :--- | :--- |
| **1.2.x** | Current Production (`main`) | Supported with active patches, edge cache updates, and cryptographic audit maintenance |
| **1.1.x** | Prior Review Milestone | Security patches backported for critical storage bugs only |
| **< 1.0.x** | Prototype / Deprecated | Unsupported |

## Threat Model & Vendor Privacy Safeguards

1. **Offline-First with Cloud Sync**: Vendor data (stock logs, Khata ledgers, profile) is written to the device first (`localStorage` / IndexedDB) so the app works offline, then synced to Cloud Firestore under `users/{uid}` when the vendor is signed in with Google. Data is **not** zero-knowledge: it is stored in Google Cloud and protected by Firestore Security Rules (owner-only access to `users/{uid}/**`, default-deny for every other path).
2. **ResQ Marketplace Visibility**: ResQ lots and negotiation messages are intentionally publicly readable so buyers can browse surplus. Writes require sign-in; only the lot owner may delete a lot, and buyers may only change reservation/payment fields. Do not put private customer data (phones of Khata customers, credit history) in ResQ documents.
3. **Client-Side Backups**: JSON backups (`santhai_emergency_backup_*.json`) are generated in the browser and downloaded directly; they are not uploaded anywhere by SanthAI. The vendor is responsible for storing the file safely.
4. **Agmarknet API Ingress Isolation**: All upstream government open data calls go through the server (`/api/mandi-prices`) over HTTPS with an 8-second timeout and response-shape validation. The API key stays server-side. When no key is set the endpoint returns a clearly flagged reference snapshot (`isLive: false`).
5. **AI Endpoint Abuse Protection**: Paid AI routes (`/api/gemini/*`, `/api/generate-video`) are rate-limited per IP, and `/live-ws` caps concurrent sessions per IP and message size. Setting `REQUIRE_AUTH=true` additionally requires a valid Firebase ID token on these routes and the live socket.
6. **Public Firebase Web Config**: The Firebase web `apiKey` in `firebase-applet-config.json` is a public client identifier, not a secret. Restrict it by HTTP referrer in Google Cloud Console and rely on Security Rules for data protection. Secrets (`GEMINI_API_KEY`, `AGMARKNET_API_KEY`) live only in server environment variables.

## Reporting a Vulnerability

If you discover a security issue or unexpected data exposure flaw in SanthAI:

1. **Direct Notification**: Email the maintainer at **`ksramkumar2148@gmail.com`** with the subject line: `[SECURITY AUDIT] SanthAI Vulnerability Report`.
2. **Details to Provide**:
   - Component / module name (e.g., `ErrorBoundary`, `KhataService`, `DataBackupService`, `/api/mandi-prices`).
   - Steps or proof-of-concept to reproduce the unexpected state or storage leakage.
   - Browser environment, device OS, and client version.
3. **Response SLA**:
   - Initial triage confirmation within **24 hours**.
   - Vulnerability assessment & patch release timeline within **72 hours**.

