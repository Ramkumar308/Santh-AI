import crypto from 'crypto';
import { initializeApp, getApps, cert, applicationDefault, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { transcribeAudioVoice } from '../server/geminiService';
import { parseSpokenStockEntry, ParsedStockVoiceInput } from './voiceStockParser';
import { ForecastEngine } from './forecast';
import { CommodityType, DailyStockLog } from '../types';

export const WHATSAPP_GRAPH_API_VERSION = 'v21.0';
export const WHATSAPP_MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB
export const WHATSAPP_MAX_AUDIO_DURATION_SEC = 120; // 2 minutes
export const WHATSAPP_RATE_LIMIT_PER_HOUR = 20;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface WhatsAppConfig {
  enabled: boolean;
  verifyToken: string;
  appSecret: string;
  accessToken: string;
  phoneNumberId: string;
  serviceAccountJson?: string;
}

export interface WhatsAppStockLogRecord {
  id: string;
  commodity: CommodityType;
  date: string;
  arrivedKg: number;
  soldKg: number;
  wasteKg: number;
  unsoldKg: number;
  notes: string;
}

export interface WhatsAppIncomingMessage {
  id: string;
  from: string;
  type: string;
  timestamp?: string;
  text?: { body?: string };
  audio?: { id?: string; mime_type?: string; voice?: boolean; duration?: number };
}

export interface WhatsAppWebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: WhatsAppIncomingMessage[];
      };
    }>;
  }>;
}

export interface WhatsAppStore {
  hasProcessedEvent(messageId: string): Promise<boolean>;
  markEventProcessed(messageId: string, expiresAtIso: string): Promise<void>;
  findVendorUidByPhone(last10Digits: string): Promise<string | null>;
  saveStockLog(uid: string, log: WhatsAppStockLogRecord): Promise<void>;
  getRecentStockLogs(uid: string, commodity: CommodityType): Promise<DailyStockLog[]>;
}

export interface WhatsAppServiceDeps {
  config: WhatsAppConfig;
  store: WhatsAppStore;
  transcribe: (audioBase64: string, mimeType?: string) => Promise<{ transcript: string }>;
  fetchFn: typeof fetch;
  now: () => number;
  logger: Pick<Console, 'warn' | 'error'>;
}

export function loadWhatsAppConfig(env: NodeJS.ProcessEnv = process.env): WhatsAppConfig {
  return {
    enabled: env.WHATSAPP_ENABLED === 'true',
    verifyToken: env.WHATSAPP_VERIFY_TOKEN || '',
    appSecret: env.WHATSAPP_APP_SECRET || '',
    accessToken: env.WHATSAPP_ACCESS_TOKEN || '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
    serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON || ''
  };
}

export function isWhatsAppEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.WHATSAPP_ENABLED === 'true';
}

/**
 * Extracts digits only and returns the trailing 10 digits for Indian mobile matching.
 */
export function normalizePhoneLast10(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Masks phone numbers for logs so raw numbers are never printed.
 */
export function maskPhone(phone: string): string {
  const last10 = normalizePhoneLast10(phone);
  if (last10.length < 4) return '****';
  return `******${last10.slice(-4)}`;
}

export function isTamilText(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

/**
 * Verifies Meta webhook GET subscription token using constant-time comparison.
 */
export function verifyWhatsAppChallenge(
  mode: unknown,
  verifyToken: unknown,
  challenge: unknown,
  expectedToken: string
): { ok: boolean; status: number; body: string } {
  if (!expectedToken) {
    return { ok: false, status: 503, body: 'WHATSAPP_VERIFY_TOKEN is not configured' };
  }
  if (mode !== 'subscribe' || typeof verifyToken !== 'string' || typeof challenge !== 'string') {
    return { ok: false, status: 403, body: 'Forbidden' };
  }

  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  const receivedBuf = Buffer.from(verifyToken, 'utf8');
  if (expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    return { ok: false, status: 403, body: 'Forbidden' };
  }

  return { ok: true, status: 200, body: challenge };
}

/**
 * Verifies Meta X-Hub-Signature-256 HMAC SHA-256 over the exact raw request body bytes.
 */
export function verifyWhatsAppSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!appSecret || !rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const receivedHex = signatureHeader.slice('sha256='.length).trim();
  if (!/^[0-9a-fA-F]{64}$/.test(receivedHex)) {
    return false;
  }

  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(receivedHex, 'hex');

  return expectedBuf.length === receivedBuf.length && crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Extracts individual WhatsApp messages from a Meta webhook event body.
 */
export function extractWhatsAppMessages(payload: WhatsAppWebhookPayload): WhatsAppIncomingMessage[] {
  if (!payload || !Array.isArray(payload.entry)) return [];
  const results: WhatsAppIncomingMessage[] = [];
  for (const entry of payload.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      const msgs = change?.value?.messages;
      if (Array.isArray(msgs)) {
        for (const m of msgs) {
          if (m && typeof m.id === 'string' && typeof m.from === 'string' && typeof m.type === 'string') {
            results.push(m);
          }
        }
      }
    }
  }
  return results;
}

// Per-sender in-memory rate limit (20 messages / hour per normalized phone key)
export class SenderRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number = WHATSAPP_RATE_LIMIT_PER_HOUR, windowMs: number = RATE_WINDOW_MS) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  public allow(senderKey: string, nowMs: number = Date.now()): boolean {
    if (this.buckets.size > 1000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.resetAt <= nowMs) this.buckets.delete(k);
      }
    }

    const existing = this.buckets.get(senderKey);
    if (!existing || existing.resetAt <= nowMs) {
      this.buckets.set(senderKey, { count: 1, resetAt: nowMs + this.windowMs });
      return true;
    }

    if (existing.count >= this.limit) {
      return false;
    }

    existing.count += 1;
    return true;
  }

  public clear(): void {
    this.buckets.clear();
  }
}

let cachedFirestore: Firestore | null = null;

function getAdminFirestore(serviceAccountJson?: string): Firestore {
  if (cachedFirestore) return cachedFirestore;

  const appName = 'santhai-whatsapp-admin';
  const existingApp = getApps().find((a) => a.name === appName);
  let app: App;

  if (existingApp) {
    app = existingApp;
  } else if (serviceAccountJson && serviceAccountJson.trim()) {
    const parsed = JSON.parse(serviceAccountJson);
    app = initializeApp(
      {
        credential: cert(parsed),
        projectId: parsed.project_id || firebaseConfig.projectId
      },
      appName
    );
  } else {
    app = initializeApp(
      {
        credential: applicationDefault(),
        projectId: firebaseConfig.projectId
      },
      appName
    );
  }

  const dbId = firebaseConfig.firestoreDatabaseId;
  cachedFirestore = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
  return cachedFirestore;
}

export function createFirestoreWhatsAppStore(serviceAccountJson?: string): WhatsAppStore {
  return {
    async hasProcessedEvent(messageId: string): Promise<boolean> {
      const db = getAdminFirestore(serviceAccountJson);
      const snap = await db.collection('whatsapp_events').doc(messageId).get();
      return snap.exists;
    },

    async markEventProcessed(messageId: string, expiresAtIso: string): Promise<void> {
      const db = getAdminFirestore(serviceAccountJson);
      await db.collection('whatsapp_events').doc(messageId).set({
        messageId,
        processedAt: new Date().toISOString(),
        expiresAt: new Date(expiresAtIso)
      });
    },

    async findVendorUidByPhone(last10Digits: string): Promise<string | null> {
      if (last10Digits.length !== 10) return null;
      const db = getAdminFirestore(serviceAccountJson);
      const candidates = [last10Digits, `91${last10Digits}`, `+91${last10Digits}`];

      // Fast indexed lookup for common stored phone formats
      const directSnap = await db.collection('users').where('phone', 'in', candidates).limit(1).get();
      if (!directSnap.empty) {
        return directSnap.docs[0].id;
      }

      // Fallback scan for formatted numbers (e.g., "+91 98401 23456")
      const scanSnap = await db.collection('users').limit(200).get();
      for (const docSnap of scanSnap.docs) {
        const data = docSnap.data();
        const storedPhone = data?.phone || data?.profile?.phone || '';
        if (normalizePhoneLast10(storedPhone) === last10Digits) {
          return docSnap.id;
        }
      }

      return null;
    },

    async saveStockLog(uid: string, log: WhatsAppStockLogRecord): Promise<void> {
      const db = getAdminFirestore(serviceAccountJson);
      await db.collection('users').doc(uid).collection('stock_logs').doc(log.id).set(log);
    },

    async getRecentStockLogs(uid: string, commodity: CommodityType): Promise<DailyStockLog[]> {
      const db = getAdminFirestore(serviceAccountJson);
      const snap = await db
        .collection('users')
        .doc(uid)
        .collection('stock_logs')
        .where('commodity', '==', commodity)
        .limit(14)
        .get();

      return snap.docs.map((d) => {
        const raw = d.data() as Record<string, any>;
        return {
          id: raw.id || d.id,
          date: raw.date || '',
          commodity: raw.commodity as CommodityType,
          receivedKg: Number(raw.arrivedKg ?? raw.receivedKg ?? 0),
          soldKg: Number(raw.soldKg ?? 0),
          wasteKg: Number(raw.wasteKg ?? 0),
          unsoldKg: Number(raw.unsoldKg ?? 0),
          vendorNotes: raw.notes || undefined
        };
      });
    }
  };
}

function sanitizeMessageIdForDocId(rawId: string): string {
  const safe = rawId.replace(/[^a-zA-Z0-9_\-]/g, '_');
  return safe.slice(0, 120) || crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 32);
}

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function sendWhatsAppTextReply(
  to: string,
  body: string,
  deps: WhatsAppServiceDeps
): Promise<boolean> {
  const { accessToken, phoneNumberId } = deps.config;
  if (!accessToken || !phoneNumberId) {
    deps.logger.warn('[WhatsApp] Missing access token or phone number ID; reply skipped.');
    return false;
  }

  const endpoint = `https://graph.facebook.com/${WHATSAPP_GRAPH_API_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`;
  const resp = await deps.fetchFn(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body }
    })
  });

  if (!resp.ok) {
    deps.logger.error(`[WhatsApp] Reply API failed with HTTP ${resp.status} for ${maskPhone(to)}`);
    return false;
  }
  return true;
}

async function downloadWhatsAppAudioBase64(
  mediaId: string,
  deps: WhatsAppServiceDeps
): Promise<{ base64: string; mimeType: string }> {
  const { accessToken } = deps.config;
  const metaUrl = `https://graph.facebook.com/${WHATSAPP_GRAPH_API_VERSION}/${encodeURIComponent(mediaId)}`;

  const metaResp = await deps.fetchFn(metaUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!metaResp.ok) {
    throw new Error(`Media metadata fetch failed (${metaResp.status})`);
  }

  const metaJson = (await metaResp.json()) as { url?: string; mime_type?: string; file_size?: number };
  if (!metaJson?.url || !isAllowedMediaUrl(metaJson.url)) {
    throw new Error('Invalid or missing media URL from Graph API');
  }
  if (typeof metaJson.file_size === 'number' && metaJson.file_size > WHATSAPP_MAX_AUDIO_BYTES) {
    throw new Error('AUDIO_TOO_LARGE');
  }

  const mediaResp = await deps.fetchFn(metaJson.url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!mediaResp.ok) {
    throw new Error(`Media download failed (${mediaResp.status})`);
  }

  const contentLen = Number(mediaResp.headers?.get?.('content-length') || '0');
  if (contentLen > WHATSAPP_MAX_AUDIO_BYTES) {
    throw new Error('AUDIO_TOO_LARGE');
  }

  const buffer = Buffer.from(await mediaResp.arrayBuffer());
  if (buffer.byteLength === 0) {
    throw new Error('Downloaded audio is empty');
  }
  if (buffer.byteLength > WHATSAPP_MAX_AUDIO_BYTES) {
    throw new Error('AUDIO_TOO_LARGE');
  }

  return {
    base64: buffer.toString('base64'),
    mimeType: 'audio/ogg'
  };
}

function buildStockReplyMessage(
  transcript: string,
  parsed: ParsedStockVoiceInput,
  log: WhatsAppStockLogRecord,
  tipEn: string,
  tipTa: string
): string {
  const useTamil = isTamilText(transcript);
  if (useTamil) {
    return [
      `கேட்டது: "${transcript}"`,
      `பதிவானது (${log.commodity} - ${log.date}):`,
      `வரவு: ${log.arrivedKg} கிலோ | விற்பனை: ${log.soldKg} கிலோ | கழிவு: ${log.wasteKg} கிலோ | மீதம்: ${log.unsoldKg} கிலோ`,
      `குறிப்பு: ${tipTa}`
    ].join('\n');
  }

  return [
    `Heard: "${transcript}"`,
    `Saved (${log.commodity} - ${log.date}):`,
    `Received: ${log.arrivedKg} kg | Sold: ${log.soldKg} kg | Waste: ${log.wasteKg} kg | Unsold: ${log.unsoldKg} kg`,
    `Tip: ${tipEn}`
  ].join('\n');
}

const defaultRateLimiter = new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR);

export interface WhatsAppProcessResult {
  processed: number;
  skippedDuplicates: number;
  rejectedRateLimit: number;
  unknownVendors: number;
  errors: number;
  repliesSent: number;
}

/**
 * Processes an incoming Meta WhatsApp Cloud API webhook payload end-to-end.
 * All errors are caught and logged without printing secrets or full phone numbers.
 */
export async function processWhatsAppWebhookPayload(
  payload: WhatsAppWebhookPayload,
  overrideDeps?: Partial<WhatsAppServiceDeps>,
  rateLimiter: SenderRateLimiter = defaultRateLimiter
): Promise<WhatsAppProcessResult> {
  const config = overrideDeps?.config || loadWhatsAppConfig();
  const deps: WhatsAppServiceDeps = {
    config,
    store: overrideDeps?.store || createFirestoreWhatsAppStore(config.serviceAccountJson),
    transcribe: overrideDeps?.transcribe || transcribeAudioVoice,
    fetchFn: overrideDeps?.fetchFn || fetch,
    now: overrideDeps?.now || (() => Date.now()),
    logger: overrideDeps?.logger || console
  };

  const result: WhatsAppProcessResult = {
    processed: 0,
    skippedDuplicates: 0,
    rejectedRateLimit: 0,
    unknownVendors: 0,
    errors: 0,
    repliesSent: 0
  };

  const messages = extractWhatsAppMessages(payload);
  for (const msg of messages) {
    const masked = maskPhone(msg.from);
    const senderLast10 = normalizePhoneLast10(msg.from);
    const eventDocId = sanitizeMessageIdForDocId(msg.id);

    try {
      // 1. Idempotency guard so Meta webhook retries do not double-log
      const alreadyProcessed = await deps.store.hasProcessedEvent(eventDocId);
      if (alreadyProcessed) {
        result.skippedDuplicates += 1;
        continue;
      }

      // 2. Per-sender rate limiting (20 msgs/hour)
      if (!rateLimiter.allow(senderLast10, deps.now())) {
        result.rejectedRateLimit += 1;
        const sent = await sendWhatsAppTextReply(
          msg.from,
          'Rate limit reached (20 messages/hour). Please try again later. / ஒரு மணி நேரத்திற்கு 20 செய்திகள் மட்டுமே அனுமதிக்கப்படும்.',
          deps
        );
        if (sent) result.repliesSent += 1;
        continue;
      }

      // Mark event processed with 7-day expiry before side-effecting retries
      const expiresAtIso = new Date(deps.now() + IDEMPOTENCY_TTL_MS).toISOString();
      await deps.store.markEventProcessed(eventDocId, expiresAtIso);

      // 3. Match registered vendor by normalized last 10 digits
      const vendorUid = await deps.store.findVendorUidByPhone(senderLast10);
      if (!vendorUid) {
        result.unknownVendors += 1;
        const sent = await sendWhatsAppTextReply(
          msg.from,
          'Register in SanthAI app first. / முதலில் SanthAI செயலியில் பதிவு செய்யவும்.',
          deps
        );
        if (sent) result.repliesSent += 1;
        continue;
      }

      // 4. Parse incoming message based on type
      let transcript = '';
      if (msg.type === 'audio') {
        const mediaId = msg.audio?.id;
        const durationSec = Number(msg.audio?.duration || 0);
        if (!mediaId) {
          throw new Error('Missing audio media ID');
        }
        if (durationSec > WHATSAPP_MAX_AUDIO_DURATION_SEC) {
          const sent = await sendWhatsAppTextReply(
            msg.from,
            `Voice note is too long (max ${WHATSAPP_MAX_AUDIO_DURATION_SEC}s). Please send a shorter note. / குரல் பதிவு மிக நீளமாக உள்ளது (${WHATSAPP_MAX_AUDIO_DURATION_SEC} வினாடிகளுக்குள் அனுப்பவும்).`,
            deps
          );
          if (sent) result.repliesSent += 1;
          result.processed += 1;
          continue;
        }

        const audio = await downloadWhatsAppAudioBase64(mediaId, deps);
        const transcription = await deps.transcribe(audio.base64, audio.mimeType);
        transcript = (transcription?.transcript || '').trim();
      } else if (msg.type === 'text') {
        transcript = (msg.text?.body || '').trim();
      } else {
        const sent = await sendWhatsAppTextReply(
          msg.from,
          'Send a voice note or text like: "Tomato arrival 50 kg waste 2 kg" / "தக்காளி வரவு 50 கிலோ கழிவு 2 கிலோ".',
          deps
        );
        if (sent) result.repliesSent += 1;
        result.processed += 1;
        continue;
      }

      if (!transcript) {
        throw new Error('Empty transcript or message body');
      }

      // 5. Parse structured stock quantities using existing voice parser
      const parsed = parseSpokenStockEntry(transcript, 'Tomato');
      const commodity: CommodityType = parsed.detectedCommodity || 'Tomato';
      const arrivedKg = Number(parsed.receivedKg || 0);
      const soldKg = Number(parsed.soldKg || 0);
      const wasteKg = Number(parsed.wasteKg || 0);
      const unsoldKg =
        typeof parsed.unsoldKg === 'number'
          ? parsed.unsoldKg
          : Math.max(0, arrivedKg - soldKg - wasteKg);

      if (arrivedKg === 0 && soldKg === 0 && wasteKg === 0) {
        throw new Error('No stock quantities detected');
      }

      // 6. Save stock log matching firebase-blueprint.json StockLogItem schema
      const dateStr = new Date(deps.now()).toISOString().slice(0, 10);
      const logId = `wa_${deps.now()}_${crypto.createHash('sha256').update(msg.id).digest('hex').slice(0, 8)}`;
      const logRecord: WhatsAppStockLogRecord = {
        id: logId,
        commodity,
        date: dateStr,
        arrivedKg,
        soldKg,
        wasteKg,
        unsoldKg,
        notes: `WhatsApp (${msg.type}): ${transcript.slice(0, 200)}`
      };

      await deps.store.saveStockLog(vendorUid, logRecord);

      // 7. Compute one quick forecast tip using existing ForecastEngine
      let tipEn = 'Log sales daily for smarter morning stock forecasts.';
      let tipTa = 'துல்லியமான முன்னறிவிப்புக்கு தினமும் விற்பனையைப் பதிவு செய்யுங்கள்.';
      try {
        const recentLogs = await deps.store.getRecentStockLogs(vendorUid, commodity);
        const forecast = ForecastEngine.calculateForecast(commodity, recentLogs, [], 0.45);
        tipEn = `Tomorrow's estimated walk-in demand for ${commodity}: ~${forecast.totalForecastKg} kg.`;
        tipTa = `நாளை ${commodity} எதிர்பார்க்கப்படும் தேவை: ~${forecast.totalForecastKg} கிலோ.`;
      } catch {
        // Non-fatal: keep default helpful tip
      }

      const replyBody = buildStockReplyMessage(transcript, parsed, logRecord, tipEn, tipTa);
      const sent = await sendWhatsAppTextReply(msg.from, replyBody, deps);
      if (sent) result.repliesSent += 1;
      result.processed += 1;
    } catch (err: any) {
      result.errors += 1;
      const errMsg = err?.message === 'AUDIO_TOO_LARGE' ? 'AUDIO_TOO_LARGE' : (err?.message || 'Unknown error');
      deps.logger.error(`[WhatsApp] Failed to process message ${eventDocId} from ${masked}: ${errMsg}`);

      try {
        const failureReply =
          errMsg === 'AUDIO_TOO_LARGE'
            ? 'Voice note is too large (max 5 MB). Please send a shorter note. / குரல் பதிவு மிகப் பெரியது (அதிகபட்சம் 5 MB).'
            : 'Could not understand, please try again. / புரியவில்லை, மீண்டும் முயற்சிக்கவும்.';
        const sent = await sendWhatsAppTextReply(msg.from, failureReply, deps);
        if (sent) result.repliesSent += 1;
      } catch (replyErr: any) {
        deps.logger.error(`[WhatsApp] Failed to send error reply to ${masked}: ${replyErr?.message || 'Unknown'}`);
      }
    }
  }

  return result;
}
