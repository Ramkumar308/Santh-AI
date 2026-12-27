/**
 * Single source of truth for the Tamil Nadu mandi reference snapshot
 * and shared Agmarknet query/cache helpers used by server.ts,
 * api/mandi-prices.ts, and vite.config.ts.
 */

export const MANDI_SNAPSHOT_DATE = '11/09/2026';

export interface RawMandiRecord {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety?: string;
  arrival_date: string;
  min_price: string;
  max_price: string;
  modal_price: string;
  arrivals_tonnes?: string;
}

export const TN_MANDI_REALTIME_DATA: RawMandiRecord[] = [
  // Tomato (Koyambedu, Madurai, Coimbatore, Salem, Dindigul, Trichy)
  { state: 'Tamil Nadu', district: 'Chennai', market: 'Koyambedu Market', commodity: 'Tomato', variety: 'Hybrid / Local', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '24', max_price: '32', modal_price: '28', arrivals_tonnes: '142' },
  { state: 'Tamil Nadu', district: 'Madurai', market: 'Mattuthavani Central Mandi', commodity: 'Tomato', variety: 'Nattu (Local)', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '22', max_price: '30', modal_price: '26', arrivals_tonnes: '88' },
  { state: 'Tamil Nadu', district: 'Coimbatore', market: 'M.G.R. Wholesale Market', commodity: 'Tomato', variety: 'Hybrid', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '25', max_price: '34', modal_price: '29', arrivals_tonnes: '95' },
  { state: 'Tamil Nadu', district: 'Salem', market: 'Uzhavar Sandhai', commodity: 'Tomato', variety: 'Local', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '23', max_price: '30', modal_price: '27', arrivals_tonnes: '54' },
  { state: 'Tamil Nadu', district: 'Dindigul', market: 'Oddanchatram Market', commodity: 'Tomato', variety: 'Hybrid Green-Red', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '20', max_price: '28', modal_price: '25', arrivals_tonnes: '180' },
  { state: 'Tamil Nadu', district: 'Tiruchirappalli', market: 'Gandhi Market', commodity: 'Tomato', variety: 'Desi', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '24', max_price: '31', modal_price: '28', arrivals_tonnes: '76' },

  // Onion (Big / Bellary & Small / Shallots)
  { state: 'Tamil Nadu', district: 'Chennai', market: 'Koyambedu Market', commodity: 'Onion', variety: 'Big Bellary', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '34', max_price: '44', modal_price: '39', arrivals_tonnes: '210' },
  { state: 'Tamil Nadu', district: 'Madurai', market: 'Mattuthavani Central Mandi', commodity: 'Onion', variety: 'Medium Grade', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '32', max_price: '42', modal_price: '37', arrivals_tonnes: '115' },
  { state: 'Tamil Nadu', district: 'Coimbatore', market: 'M.G.R. Wholesale Market', commodity: 'Onion', variety: 'Big Red', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '35', max_price: '45', modal_price: '40', arrivals_tonnes: '130' },
  { state: 'Tamil Nadu', district: 'Tiruchirappalli', market: 'Gandhi Market', commodity: 'Onion', variety: 'Small Onion (Chinna Vengayam)', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '48', max_price: '65', modal_price: '56', arrivals_tonnes: '92' },
  { state: 'Tamil Nadu', district: 'Dindigul', market: 'Dindigul Town Market', commodity: 'Onion', variety: 'Local Red', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '33', max_price: '41', modal_price: '36', arrivals_tonnes: '74' },

  // Potato
  { state: 'Tamil Nadu', district: 'Chennai', market: 'Koyambedu Market', commodity: 'Potato', variety: 'Jyoti / Agra Special', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '28', max_price: '36', modal_price: '32', arrivals_tonnes: '160' },
  { state: 'Tamil Nadu', district: 'Coimbatore', market: 'M.G.R. Wholesale Market', commodity: 'Potato', variety: 'Hassan Grade A', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '27', max_price: '35', modal_price: '31', arrivals_tonnes: '105' },
  { state: 'Tamil Nadu', district: 'Madurai', market: 'Mattuthavani Central Mandi', commodity: 'Potato', variety: 'Local Medium', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '29', max_price: '37', modal_price: '33', arrivals_tonnes: '78' },
  { state: 'Tamil Nadu', district: 'The Nilgiris', market: 'Ooty Central Market', commodity: 'Potato', variety: 'Nilgiri Fresh Potato', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '32', max_price: '42', modal_price: '37', arrivals_tonnes: '95' },

  // Brinjal (Eggplant)
  { state: 'Tamil Nadu', district: 'Chennai', market: 'Koyambedu Market', commodity: 'Brinjal', variety: 'Striped Purple', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '28', max_price: '38', modal_price: '33', arrivals_tonnes: '45' },
  { state: 'Tamil Nadu', district: 'Salem', market: 'Uzhavar Sandhai', commodity: 'Brinjal', variety: 'Green Round', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '26', max_price: '35', modal_price: '30', arrivals_tonnes: '38' },
  { state: 'Tamil Nadu', district: 'Dindigul', market: 'Oddanchatram Market', commodity: 'Brinjal', variety: 'Local Long Green', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '24', max_price: '32', modal_price: '28', arrivals_tonnes: '62' },
  { state: 'Tamil Nadu', district: 'Madurai', market: 'Mattuthavani Central Mandi', commodity: 'Brinjal', variety: 'Purple Oval', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '30', max_price: '40', modal_price: '35', arrivals_tonnes: '41' },

  // Cabbage
  { state: 'Tamil Nadu', district: 'Chennai', market: 'Koyambedu Market', commodity: 'Cabbage', variety: 'Green Fresh', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '18', max_price: '26', modal_price: '22', arrivals_tonnes: '75' },
  { state: 'Tamil Nadu', district: 'The Nilgiris', market: 'Ooty Central Market', commodity: 'Cabbage', variety: 'Nilgiri Hill Cabbage', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '16', max_price: '24', modal_price: '20', arrivals_tonnes: '110' },
  { state: 'Tamil Nadu', district: 'Coimbatore', market: 'M.G.R. Wholesale Market', commodity: 'Cabbage', variety: 'Local Green', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '19', max_price: '27', modal_price: '23', arrivals_tonnes: '58' },
  { state: 'Tamil Nadu', district: 'Tiruchirappalli', market: 'Gandhi Market', commodity: 'Cabbage', variety: 'Medium Solid', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '17', max_price: '25', modal_price: '21', arrivals_tonnes: '44' },

  // Carrot
  { state: 'Tamil Nadu', district: 'The Nilgiris', market: 'Ooty Central Market', commodity: 'Carrot', variety: 'Ooty Hill Washed', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '42', max_price: '58', modal_price: '50', arrivals_tonnes: '140' },
  { state: 'Tamil Nadu', district: 'Chennai', market: 'Koyambedu Market', commodity: 'Carrot', variety: 'Grade A Washed', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '44', max_price: '60', modal_price: '52', arrivals_tonnes: '85' },
  { state: 'Tamil Nadu', district: 'Coimbatore', market: 'M.G.R. Wholesale Market', commodity: 'Carrot', variety: 'Nilgiri Fresh', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '40', max_price: '54', modal_price: '47', arrivals_tonnes: '68' },
  { state: 'Tamil Nadu', district: 'Madurai', market: 'Mattuthavani Central Mandi', commodity: 'Carrot', variety: 'Local Washed', arrival_date: MANDI_SNAPSHOT_DATE, min_price: '42', max_price: '56', modal_price: '49', arrivals_tonnes: '48' }
];

export interface MandiQueryOptions {
  state?: string;
  commodity?: string;
  market?: string;
  district?: string;
  limit?: number;
  offset?: number;
  apiKey?: string;
}

export interface MandiStats {
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  sampleCount: number;
}

export interface MandiPriceResponsePayload {
  status: 'ok';
  source: string;
  isLive: boolean;
  dataNote: string;
  arrivalDate: string;
  records: any[];
  total: number;
  stats: MandiStats | null;
  updatedAt: string;
}

// Daily in-memory cache so upstream Agmarknet API is not called on every request.
// TODO: For multi-instance deployments, persist the daily cache in Firestore (`mandi_cache/latest`).
const dailyMandiCache = new Map<string, { dayKey: string; payload: MandiPriceResponsePayload }>();

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Parses DD/MM/YYYY or YYYY-MM-DD arrival_date into epoch ms, or null if unparseable.
 */
export function parseArrivalDateMs(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();

  const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    const year = Number(dmy[3]);
    const dt = new Date(Date.UTC(year, month, day));
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }

  const ymd = trimmed.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]) - 1;
    const day = Number(ymd[3]);
    const dt = new Date(Date.UTC(year, month, day));
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

export function isArrivalDateStale(dateStr?: string, maxAgeDays: number = 2): boolean {
  const ms = parseArrivalDateMs(dateStr);
  if (ms === null) return true;
  const ageMs = Date.now() - ms;
  return ageMs > maxAgeDays * 24 * 60 * 60 * 1000;
}

function computeMandiStats(records: any[]): MandiStats | null {
  if (records.length === 0) return null;
  const prices = records
    .map(r => parseFloat(r.modal_price || r.modalPricePerKg || '0'))
    .filter(p => !isNaN(p) && p > 0);
  if (prices.length === 0) return null;

  const sum = prices.reduce((a, b) => a + b, 0);
  const mean = Math.round((sum / prices.length) * 10) / 10;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const variance =
    prices.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) /
    (prices.length > 1 ? prices.length - 1 : 1);
  const stdDev = Math.round(Math.max(1.5, Math.sqrt(variance)) * 10) / 10;

  return { mean, stdDev, min, max, sampleCount: prices.length };
}

export async function fetchMandiPricesWithCache(
  options: MandiQueryOptions = {}
): Promise<MandiPriceResponsePayload> {
  const requestedState = (options.state || 'Tamil Nadu').trim();
  const requestedCommodity = options.commodity?.trim() || '';
  const requestedMarket = options.market?.trim() || '';
  const requestedDistrict = options.district?.trim() || '';
  const requestedLimit = Math.max(1, Math.min(100, Number(options.limit) || 50));
  const requestedOffset = Math.max(0, Number(options.offset) || 0);
  const apiKey = options.apiKey?.trim() || '';

  const dayKey = getUtcDayKey();
  const cacheKey = JSON.stringify({
    state: requestedState.toLowerCase(),
    commodity: requestedCommodity.toLowerCase(),
    market: requestedMarket.toLowerCase(),
    district: requestedDistrict.toLowerCase(),
    limit: requestedLimit,
    offset: requestedOffset,
    hasKey: Boolean(apiKey)
  });

  const cached = dailyMandiCache.get(cacheKey);
  if (cached && cached.dayKey === dayKey) {
    return cached.payload;
  }

  let rawRecords: any[] = [];
  let isLive = false;
  // Keep `source` string unchanged for backward compatibility with existing clients
  let source = 'Real-Time Tamil Nadu Mandi Feed';

  if (apiKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);

      let url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(apiKey)}&format=json&limit=${requestedLimit}&offset=${requestedOffset}`;
      if (requestedState) {
        url += `&filters[state]=${encodeURIComponent(requestedState)}`;
      }
      if (requestedCommodity) {
        url += `&filters[commodity]=${encodeURIComponent(requestedCommodity)}`;
      }
      if (requestedMarket) {
        url += `&filters[market]=${encodeURIComponent(requestedMarket)}`;
      }
      if (requestedDistrict) {
        url += `&filters[district]=${encodeURIComponent(requestedDistrict)}`;
      }

      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const liveList = Array.isArray(data?.records) ? data.records : Array.isArray(data) ? data : [];
        if (liveList.length > 0) {
          rawRecords = liveList;
          isLive = true;
          source = 'Live Agmarknet API (data.gov.in)';
        }
      }
    } catch (err) {
      console.warn('Direct data.gov.in fetch failed, serving reference snapshot:', err);
    }
  }

  if (!isLive || rawRecords.length === 0) {
    rawRecords = TN_MANDI_REALTIME_DATA;
    isLive = false;
  }

  // Keep post-filter in place for fallback data and partial upstream matching
  let filtered = [...rawRecords];
  if (requestedCommodity) {
    filtered = filtered.filter(r => (r.commodity || '').toLowerCase().includes(requestedCommodity.toLowerCase()));
  }
  if (requestedMarket) {
    filtered = filtered.filter(r => (r.market || '').toLowerCase().includes(requestedMarket.toLowerCase()));
  }
  if (requestedDistrict) {
    filtered = filtered.filter(r => (r.district || '').toLowerCase().includes(requestedDistrict.toLowerCase()));
  }

  if (!isLive && requestedOffset > 0) {
    filtered = filtered.slice(requestedOffset);
  }
  filtered = filtered.slice(0, requestedLimit);

  const arrivalDate =
    filtered.find(r => typeof r.arrival_date === 'string' && r.arrival_date.trim())?.arrival_date ||
    MANDI_SNAPSHOT_DATE;

  const dataNote = isLive
    ? `Live wholesale records from Agmarknet (data.gov.in), arrival date ${arrivalDate}.`
    : `Reference snapshot from ${MANDI_SNAPSHOT_DATE}, not live Agmarknet data. Configure AGMARKNET_API_KEY on the server for live updates.`;

  const payload: MandiPriceResponsePayload = {
    status: 'ok',
    source,
    isLive,
    dataNote,
    arrivalDate,
    records: filtered,
    total: filtered.length,
    stats: computeMandiStats(filtered),
    updatedAt: new Date().toISOString()
  };

  if (dailyMandiCache.size > 100) {
    for (const [k, v] of dailyMandiCache.entries()) {
      if (v.dayKey !== dayKey) dailyMandiCache.delete(k);
    }
  }
  dailyMandiCache.set(cacheKey, { dayKey, payload });

  return payload;
}
