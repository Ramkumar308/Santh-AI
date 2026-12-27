# WhatsApp Cloud API Voice-Note Setup Guide

This guide explains how to enable SanthAI's opt-in WhatsApp webhook (`GET/POST /api/whatsapp/webhook`) using the Meta WhatsApp Cloud API. By default `WHATSAPP_ENABLED="false"`, so the app behaves identically when unconfigured.

---

## 1. Prerequisites

- A Meta Developer account at <https://developers.facebook.com/>
- A **user-owned** Firebase / Google Cloud project (with billing/IAM access so server-side `firebase-admin` can read `users/{uid}` and write `users/{uid}/stock_logs/{id}` and `whatsapp_events/{id}`).
  - *Note:* Google-hosted Starter Tier preview projects do not allow granting IAM roles to server-side Admin SDK calls.
- Your vendor's mobile number saved on their Firestore document `users/{uid}.phone` (last 10 digits are matched after stripping formatting).

---

## 2. Create the Meta App & Free Test Number

1. Go to Meta for Developers → **Create App** → choose **Business**.
2. Add the **WhatsApp** product to your app.
3. Under **WhatsApp → API Setup**, copy:
   - **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID`
   - **Temporary access token** (or permanent System User token for production) → `WHATSAPP_ACCESS_TOKEN`
4. Under **App Settings → Basic**, copy:
   - **App Secret** → `WHATSAPP_APP_SECRET`
5. Choose any random secret string for webhook verification → `WHATSAPP_VERIFY_TOKEN`
6. Add your personal WhatsApp number under **To → Manage phone number list** (Meta's free test sandbox only sends replies to verified recipient numbers).

---

## 3. Configure Environment Variables

Add these variables to your local `.env` (never commit real secrets):

```bash
WHATSAPP_ENABLED="true"
WHATSAPP_VERIFY_TOKEN="your-random-verify-token"
WHATSAPP_APP_SECRET="your-meta-app-secret"
WHATSAPP_ACCESS_TOKEN="your-meta-graph-api-token"
WHATSAPP_PHONE_NUMBER_ID="your-phone-number-id"

# Provide ONE of the following for firebase-admin (never commit keys):
# FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
# GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account.json"
```

---

## 4. Expose Locally with ngrok & Register the Webhook

1. Start SanthAI locally:
   ```bash
   npm run dev
   ```
2. Start ngrok pointing at port `3000`:
   ```bash
   ngrok http 3000
   ```
3. Copy the HTTPS forwarding URL (e.g. `https://abcd-1234.ngrok-free.app`).
4. In Meta Developer Console → **WhatsApp → Configuration → Webhook**:
   - **Callback URL:** `https://abcd-1234.ngrok-free.app/api/whatsapp/webhook`
   - **Verify token:** exact value of `WHATSAPP_VERIFY_TOKEN`
   - Click **Verify and Save** (`GET /api/whatsapp/webhook` must return `hub.challenge` with HTTP 200).
5. Under **Webhook fields**, subscribe to **`messages`**.

---

## 5. Test Flows

1. Send a **voice note** from your verified WhatsApp number (e.g. Tamil: *"தக்காளி வரவு 50 கிலோ கழிவு 2 கிலோ"* or English: *"Tomato arrival 50 kg waste 2 kg"*).
2. Send a **text message** with the same phrasing.
3. Expected response:
   - Registered vendor → saved under `users/{uid}/stock_logs/{id}` (`arrivedKg`, `soldKg`, `wasteKg`, `unsoldKg`, `date`, `commodity`, `notes`), followed by a bilingual reply with the transcript, parsed quantities, and a next-day forecast tip.
   - Unknown phone number → bilingual reply asking you to register in SanthAI first.
   - Duplicate Meta retry (`message.id` already in `whatsapp_events`) → skipped cleanly without double-logging.
   - Unsupported type (photo/sticker/location) → short usage hint.

---

## 6. Firestore TTL Cleanup for `whatsapp_events`

Processed message IDs are stored in `whatsapp_events/{messageId}` with an `expiresAt` timestamp set 7 days ahead. In the Firebase Console (**Firestore → Time-to-live**), create a TTL policy on collection group `whatsapp_events` and field `expiresAt` so old idempotency records expire automatically.

---

## 7. Known Limits & Safety

- **Audio limits:** Max `5 MB` file size and `120 seconds` duration; longer/larger clips are rejected before calling transcription.
- **Rate limit:** `20` messages per sender per hour (in-memory per server instance; resets on restart).
- **Privacy:** Tokens and full phone numbers are never logged (`******1234` masked format only).
- **Free sandbox token expiry:** Meta's temporary token expires after 24 hours. Use a permanent System User token for production deployments.
- **Noisy market audio:** Tamil transcription accuracy varies in heavy mandi background noise; always verify logged quantities inside the app.
- **Webhook acknowledgment:** `POST /api/whatsapp/webhook` responds `200 OK` immediately and processes asynchronously to avoid Meta retries.
