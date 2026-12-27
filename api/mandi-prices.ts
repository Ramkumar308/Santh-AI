/**
 * API Endpoint: GET /api/mandi-prices
 * Uses shared snapshot, daily cache, and Agmarknet filtering helpers from src/data/mandiSnapshot.ts.
 */
import {
  TN_MANDI_REALTIME_DATA,
  fetchMandiPricesWithCache
} from '../src/data/mandiSnapshot';

export { TN_MANDI_REALTIME_DATA };

export default async function handler(req: any, res: any) {
  const apiKey = process.env.AGMARKNET_API_KEY || process.env.VITE_AGMARKNET_API_KEY;
  const urlObj = req.url ? new URL(req.url, 'http://localhost') : null;
  const requestedState = (req.query?.state || urlObj?.searchParams.get('state') || 'Tamil Nadu').trim();
  const requestedCommodity = (req.query?.commodity || urlObj?.searchParams.get('commodity'))?.trim();
  const requestedMarket = (req.query?.market || urlObj?.searchParams.get('market'))?.trim();
  const requestedDistrict = (req.query?.district || urlObj?.searchParams.get('district'))?.trim();
  const requestedLimit = parseInt(req.query?.limit || urlObj?.searchParams.get('limit') || '50', 10) || 50;
  const requestedOffset = parseInt(req.query?.offset || urlObj?.searchParams.get('offset') || '0', 10) || 0;

  const payload = await fetchMandiPricesWithCache({
    state: requestedState,
    commodity: requestedCommodity,
    market: requestedMarket,
    district: requestedDistrict,
    limit: requestedLimit,
    offset: requestedOffset,
    apiKey
  });

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=1800');
  return res.status(200).json(payload);
}
