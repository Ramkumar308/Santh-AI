/**
 * SanthAI Mandi Lab — Automated Test & Scenario Verification Suite
 *
 * Usage:
 *   npm test                         # Full output across all 10 suites
 *   npm run test:fast                # Compact suite table + failures only
 *   npm run test:json                # Structured JSON output for CI
 *   npm test -- --suite=fuzz         # Run a single suite by substring
 *   npm test -- --filter=tamil       # Run matching test names only
 */

import crypto from 'crypto';
import { PricingEngine } from '../pricing';
import { ForecastEngine } from '../forecast';
import { KhataService } from '../khata';
import { ResQService } from '../resq';
import { parseSpokenStockEntry } from '../voiceStockParser';
import {
  WHATSAPP_MAX_AUDIO_BYTES,
  WHATSAPP_MAX_AUDIO_DURATION_SEC,
  WHATSAPP_RATE_LIMIT_PER_HOUR,
  SenderRateLimiter,
  WhatsAppConfig,
  WhatsAppStockLogRecord,
  WhatsAppStore,
  WhatsAppWebhookPayload,
  maskPhone,
  normalizePhoneLast10,
  processWhatsAppWebhookPayload,
  verifyWhatsAppChallenge,
  verifyWhatsAppSignature
} from '../whatsappService';
import {
  MandiPriceRecord,
  DailyStockLog,
  BulkOrderBoardItem,
  KhataCustomer,
  VendorProfile,
  CommodityType
} from '../../types';
import { CACHED_TN_MANDI_PRICES, INITIAL_STOCK_LOGS } from '../../data/commodities';
import {
  MANDI_SNAPSHOT_DATE,
  isArrivalDateStale,
  parseArrivalDateMs,
  fetchMandiPricesWithCache
} from '../../data/mandiSnapshot';
import { VENDOR_NOTEBOOK_14_DAY_SALES } from '../../data/marketIntelligence';
import { TestRunner, createRng, randomInt } from './harness';

async function main() {
  const runner = new TestRunner();

  // --- SUITE 1: PricingEngine ---
  await runner.suite('1. PricingEngine & Mandi Statistical Analysis', (t) => {
    const mockRecords: MandiPriceRecord[] = [
      {
        id: 'koyambedu-tomato-1',
        state: 'Tamil Nadu',
        district: 'Chennai',
        market: 'Koyambedu',
        commodity: 'Tomato',
        date: '2026-09-15',
        minPricePerKg: 20,
        maxPricePerKg: 30,
        modalPricePerKg: 25,
        arrivalTons: 100
      },
      {
        id: 'madurai-tomato-1',
        state: 'Tamil Nadu',
        district: 'Madurai',
        market: 'Mattuthavani',
        commodity: 'Tomato',
        date: '2026-09-15',
        minPricePerKg: 22,
        maxPricePerKg: 32,
        modalPricePerKg: 27,
        arrivalTons: 80
      },
      {
        id: 'dindigul-tomato-1',
        state: 'Tamil Nadu',
        district: 'Dindigul',
        market: 'Oddanchatram',
        commodity: 'Tomato',
        date: '2026-09-15',
        minPricePerKg: 24,
        maxPricePerKg: 34,
        modalPricePerKg: 29,
        arrivalTons: 120
      }
    ];

    const stats = PricingEngine.getMandiStats(mockRecords, 'Tomato');
    t.eq(stats.mean, 27, 'Computes correct mean modal price across mandis (27.0)');
    t.eq(stats.min, 20, 'Identifies minimum wholesale floor price across markets');
    t.eq(stats.max, 34, 'Identifies maximum wholesale ceiling price across markets');
    t.assert(stats.stdDev > 0, 'Computes non-zero standard deviation for pricing dispersion', `Received: ${stats.stdDev}`);

    const fairEval = PricingEngine.evaluateVendorPrice(28, 'Tomato', mockRecords);
    t.eq(fairEval.isOutlier, false, 'Validates fair pricing has no outlier classification');
    t.eq(fairEval.outlierType, 'none', 'Classifies price accurately as fair (outlierType === "none")');
    t.inRange(
      fairEval.currentSellingPrice,
      fairEval.fairPriceRange[0],
      fairEval.fairPriceRange[1],
      'Confirms retail price sits within calculated fair price range'
    );

    const gougeEval = PricingEngine.evaluateVendorPrice(60, 'Tomato', mockRecords);
    t.assert(gougeEval.isOutlier && gougeEval.outlierType === 'gouging', 'Detects predatory price gouging (+100% markup)');

    const undercutEval = PricingEngine.evaluateVendorPrice(12, 'Tomato', mockRecords);
    t.assert(undercutEval.isOutlier && undercutEval.outlierType === 'undercutting', 'Detects unsustainable price undercutting');
  });

  // --- SUITE 2: ForecastEngine ---
  await runner.suite('2. ForecastEngine & Exponential Demand Smoothing', (t) => {
    const emptyLogs: DailyStockLog[] = [];
    const bulkOrders: BulkOrderBoardItem[] = [
      {
        id: 'bulk-1',
        institutionName: 'Sri Krishna Mess',
        institutionType: 'Hotel/Mess',
        commodity: 'Tomato',
        dailyRequirementKg: 20,
        weeklySchedule: 'Daily',
        targetPricePerKg: 30,
        contactPerson: 'Krishna',
        contactPhone: '9841234567',
        location: 'Near Bus Stand',
        claimedByVendor: true,
        notes: 'Early morning delivery'
      },
      {
        id: 'bulk-2',
        institutionName: 'Hotel Saravana',
        institutionType: 'Hotel/Mess',
        commodity: 'Tomato',
        dailyRequirementKg: 15,
        weeklySchedule: 'Mon-Fri',
        targetPricePerKg: 30,
        contactPerson: 'Saravanan',
        contactPhone: '9841234568',
        location: 'Main Road',
        claimedByVendor: false,
        notes: 'Requires grade A'
      }
    ];

    const coldStart = ForecastEngine.calculateForecast('Tomato', emptyLogs, bulkOrders);
    t.eq(coldStart.historyDays, 0, 'Identifies 0 historical log cold start scenario');
    t.eq(coldStart.precommittedBulkKg, 20, 'Includes only claimed bulk institutional orders (20 kg)');
    t.eq(coldStart.totalForecastKg, 50, 'Combines walk-in baseline (30kg) + claimed bulk (20kg) = 50kg');

    const sampleLogs: DailyStockLog[] = [
      { id: '1', date: '2026-09-10', commodity: 'Tomato', receivedKg: 40, soldKg: 35, unsoldKg: 3, wasteKg: 2 },
      { id: '2', date: '2026-09-11', commodity: 'Tomato', receivedKg: 40, soldKg: 40, unsoldKg: 0, wasteKg: 0 },
      { id: '3', date: '2026-09-12', commodity: 'Tomato', receivedKg: 45, soldKg: 42, unsoldKg: 2, wasteKg: 1 }
    ];

    const smoothingForecast = ForecastEngine.calculateForecast('Tomato', sampleLogs, bulkOrders, 0.45);
    t.eq(smoothingForecast.historyDays, 3, 'Tracks correct number of historical days');
    t.assert(
      smoothingForecast.walkInForecastKg > 35 && smoothingForecast.walkInForecastKg < 45,
      'Computes smoothed forecast between historical bounds',
      `Received: ${smoothingForecast.walkInForecastKg}`
    );
    t.eq(
      smoothingForecast.totalForecastKg,
      smoothingForecast.walkInForecastKg + 20,
      'Properly adds pre-committed bulk orders to smoothed walk-in demand'
    );
  });

  // --- SUITE 3: KhataService ---
  await runner.suite('3. KhataService & Customer Credit Risk Scoring', (t) => {
    const testCustomer: KhataCustomer = {
      id: 'cust-101',
      name: 'Annamalai Tea Stall',
      phone: '+919876543210',
      totalDue: 1200,
      creditLimit: 3000,
      lastPurchaseDate: '2026-09-12',
      riskScore: 25,
      riskLevel: 'Low',
      onTimePaymentRatio: 0.85,
      notes: 'Long standing tea stall customer',
      transactions: [
        { id: 'tx-1', date: '2026-09-10', type: 'CREDIT', amount: 800, itemsDescription: 'Ginger & Lemon' },
        { id: 'tx-2', date: '2026-09-12', type: 'PAYMENT', amount: 500, daysDelayed: 0 },
        { id: 'tx-3', date: '2026-09-13', type: 'CREDIT', amount: 900, itemsDescription: 'Ginger & Mint' }
      ]
    };

    const calculatedBalance = testCustomer.transactions.reduce(
      (sum, tx) => sum + (tx.type === 'CREDIT' ? tx.amount : -tx.amount),
      0
    );
    t.eq(calculatedBalance, 1200, 'Calculates ledger balance matching customer record (800 - 500 + 900 = 1200)');

    const remainingCredit = testCustomer.creditLimit - testCustomer.totalDue;
    t.eq(remainingCredit, 1800, 'Maintains accurate credit headroom (3000 - 1200 = 1800)');
    t.assert(testCustomer.totalDue < testCustomer.creditLimit, 'Customer does not breach hard credit limit');

    const mockVendor: VendorProfile = {
      id: 'vendor-1',
      name: 'SanthAI Mandi Traders',
      phone: '9840123456',
      marketName: 'Koyambedu, Chennai',
      stallNumber: 'Shop #12',
      upiId: 'santhai.traders@okaxis',
      closingTimeStr: '20:00',
      marketClosingHour: 20
    };

    const upiUrl = KhataService.generateUpiUrl(testCustomer, mockVendor);
    t.assert(upiUrl.startsWith('upi://pay?'), 'Generates valid NPCI UPI URI scheme (upi://pay)');
    t.assert(upiUrl.includes('am=1200.00'), 'Encodes exact customer totalDue balance (am=1200.00)', `Received: ${upiUrl}`);
    t.assert(upiUrl.includes('pa=santhai.traders%40okaxis'), 'Encodes vendor merchant UPI VPA');
    t.assert(upiUrl.includes('tn=Khata%20Due%20-%20Annamalai%20Tea%20Stall'), 'Encodes customer name into transaction note');

    const partialUpiUrl = KhataService.generateUpiUrl(testCustomer, mockVendor, 600);
    t.assert(partialUpiUrl.includes('am=600.00'), 'Supports partial settlement override amount (am=600.00)');

    const waUrl = KhataService.createReminderWhatsAppUrl(testCustomer, mockVendor, 'en');
    t.assert(waUrl.startsWith('https://wa.me/'), 'Generates valid wa.me deep link');
    t.assert(waUrl.includes('1200'), 'Includes customer totalDue amount in reminder payload');
  });

  // --- SUITE 4: ResQService ---
  await runner.suite('4. ResQService Zero-Waste Markdown Optimization', (t) => {
    const mockVendorProfile: VendorProfile = {
      id: 'vendor-1',
      name: 'Senthil Kumar',
      phone: '9876543210',
      marketName: 'Koyambedu Wholesale Market, Chennai',
      stallNumber: 'Shop #14',
      upiId: 'senthil@oksbi',
      closingTimeStr: '20:00',
      marketClosingHour: 20
    };

    const mockLogs: DailyStockLog[] = [
      { id: 'log-1', date: '2026-09-15', commodity: 'Tomato', receivedKg: 50, soldKg: 38, unsoldKg: 12, wasteKg: 0 }
    ];

    const vendorPrices = {
      Tomato: 32,
      Onion: 40,
      Potato: 35,
      Brinjal: 30,
      Cabbage: 25,
      Carrot: 50,
      GreenChilli: 60,
      Ginger: 90
    };

    const eveningAlerts = ResQService.detectSurplusAlerts(mockLogs, vendorPrices as any, mockVendorProfile, 17.5);
    t.eq(eveningAlerts.length, 1, 'Detects surplus produce with unsold quantity >= 5kg');
    t.eq(eveningAlerts[0].commodity, 'Tomato', 'Matches correct surplus commodity');
    t.inRange(eveningAlerts[0].discountPercent, 15, 45, 'Computes markdown discount within safe 15%-45% margin');
    t.assert(eveningAlerts[0].suggestedMarkdownPrice < 32, 'Markdown price is strictly lower than normal retail price');

    const lateAlerts = ResQService.detectSurplusAlerts(mockLogs, vendorPrices as any, mockVendorProfile, 19.5);
    t.eq(lateAlerts[0].urgency, 'high', 'Escalates urgency to "high" when <= 2 hours remaining until market close');
    t.assert(
      lateAlerts[0].discountPercent >= eveningAlerts[0].discountPercent,
      'Increases markdown discount as closing deadline approaches'
    );
  });

  // --- SUITE 5: Voice-to-Text Stock Parser ---
  await runner.suite('5. Voice-to-Text Stock & Wastage Parser (Low-Literacy)', (t) => {
    const tamilInput = parseSpokenStockEntry('தக்காளி வரவு 50 கிலோ கழிவு 2 கிலோ');
    t.eq(tamilInput.detectedCommodity, 'Tomato', 'Detects Tamil commodity name (தக்காளி -> Tomato)');
    t.eq(tamilInput.receivedKg, 50, 'Extracts arrival/received quantity from Tamil phrase (50 kg)');
    t.eq(tamilInput.wasteKg, 2, 'Extracts wastage quantity from Tamil phrase (2 kg)');
    t.eq(tamilInput.confidence, 'high', 'Achieves high confidence score when both arrival and waste parsed');
    t.assert(
      tamilInput.summaryTa.includes('50') && tamilInput.summaryTa.includes('2'),
      'Generates accurate Tamil readout summary for verbal feedback'
    );

    const englishInput = parseSpokenStockEntry('Onion arrival 60 kg waste 3 kg');
    t.eq(englishInput.detectedCommodity, 'Onion', 'Detects English commodity name (Onion)');
    t.eq(englishInput.receivedKg, 60, 'Extracts arrival quantity from English phrase (60 kg)');
    t.eq(englishInput.wasteKg, 3, 'Extracts waste quantity from English phrase (3 kg)');

    const fullBreakdown = parseSpokenStockEntry('உருளைக்கிழங்கு வரவு 40 கிலோ விற்பனை 35 கிலோ கழிவு 1 கிலோ');
    t.eq(fullBreakdown.detectedCommodity, 'Potato', 'Detects Potato from Tamil உருளைக்கிழங்கு');
    t.eq(fullBreakdown.receivedKg, 40, 'Extracts received quantity (40 kg)');
    t.eq(fullBreakdown.soldKg, 35, 'Extracts spoken sold quantity (35 kg)');
    t.eq(fullBreakdown.wasteKg, 1, 'Extracts spoken waste quantity (1 kg)');
    t.eq(fullBreakdown.unsoldKg, 4, 'Correctly balances unsold stock (40 - 35 - 1 = 4 kg)');

    const wordNumberInput = parseSpokenStockEntry('இருபது கிலோ கேரட் வரவு ஒரு கிலோ வேஸ்ட்');
    t.eq(wordNumberInput.detectedCommodity, 'Carrot', 'Detects Carrot from Tamil கேரட்');
    t.eq(wordNumberInput.receivedKg, 20, 'Translates Tamil spoken number words (இருபது -> 20)');
    t.eq(wordNumberInput.wasteKg, 1, 'Translates Tamil spoken waste word (ஒரு -> 1)');

    const fallbackInput = parseSpokenStockEntry('arrival 55 kg waste 2 kg', 'Carrot');
    t.eq(fallbackInput.receivedKg, 55, 'Extracts quantity when commodity name omitted');
    t.eq(fallbackInput.wasteKg, 2, 'Extracts waste when commodity name omitted');
  });

  // --- SUITE 6: Daily Potential Profit Calculator ---
  await runner.suite('6. Daily Potential Profit Calculator (PricesModule)', (t) => {
    const vendorPrices: Record<CommodityType, number> = {
      Tomato: 36,
      Onion: 48,
      Potato: 38,
      Brinjal: 40,
      Cabbage: 28,
      Carrot: 60
    };

    const estimate = PricingEngine.calculateDailyProfitEstimate({
      vendorPrices,
      mandiRecords: CACHED_TN_MANDI_PRICES,
      stockLogs: INITIAL_STOCK_LOGS,
      calculationBasis: 'daily_arrival',
      includeWastageAdjustment: false
    });

    t.eq(estimate.items.length, 6, 'Calculates estimates for all 6 produce commodities');
    t.assert(estimate.totalPotentialProfit > 0, 'Total projected profit is positive with standard markups');
    t.assert(estimate.totalWholesaleCost > 0, 'Computes positive total wholesale procurement outlay');
    t.assert(estimate.totalPotentialRevenue > estimate.totalWholesaleCost, 'Total revenue exceeds wholesale cost');
    t.assert(estimate.overallRoiPercent > 0, 'Calculates positive overall return on investment percentage');

    const tomatoItem = estimate.items.find(i => i.commodity === 'Tomato')!;
    const tomatoStats = PricingEngine.getMandiStats(CACHED_TN_MANDI_PRICES, 'Tomato');
    const expectedTomatoMargin = 36 - tomatoStats.modal;
    t.eq(tomatoItem.grossMarginPerKg, expectedTomatoMargin, 'Accurately computes gross margin per kg (Selling - Mandi Modal)');
    t.eq(tomatoItem.potentialProfit, tomatoItem.stockKg * expectedTomatoMargin, 'Computes profit equal to stock multiplied by margin');
    t.assert(
      tomatoItem.status === 'highly_profitable' || tomatoItem.status === 'moderate',
      'Classifies profitable item correctly'
    );

    const underpricedVendorPrices = { ...vendorPrices, Tomato: 20 };
    const lossEstimate = PricingEngine.calculateDailyProfitEstimate({
      vendorPrices: underpricedVendorPrices,
      mandiRecords: CACHED_TN_MANDI_PRICES,
      stockLogs: INITIAL_STOCK_LOGS,
      calculationBasis: 'daily_arrival'
    });
    const underpricedTomato = lossEstimate.items.find(i => i.commodity === 'Tomato')!;
    t.assert(underpricedTomato.potentialProfit < 0, 'Detects negative profit when selling below wholesale');
    t.eq(underpricedTomato.status, 'loss_risk', 'Assigns loss_risk status to produce priced below mandi cost');
    t.assert(lossEstimate.lossRiskCommodities.includes('Tomato'), 'Includes underpriced produce in lossRiskCommodities list');

    const unsoldEstimate = PricingEngine.calculateDailyProfitEstimate({
      vendorPrices,
      mandiRecords: CACHED_TN_MANDI_PRICES,
      stockLogs: INITIAL_STOCK_LOGS,
      calculationBasis: 'remaining_unsold'
    });
    t.assert(unsoldEstimate.totalStockKg < estimate.totalStockKg, 'Remaining unsold stock volume is less than full daily arrival volume');
    t.eq(unsoldEstimate.calculationBasis, 'remaining_unsold', 'Stores correct calculation basis tag');

    const customEstimate = PricingEngine.calculateDailyProfitEstimate({
      vendorPrices,
      mandiRecords: CACHED_TN_MANDI_PRICES,
      stockLogs: INITIAL_STOCK_LOGS,
      customStockOverrides: { Tomato: 120 }
    });
    const customTomato = customEstimate.items.find(i => i.commodity === 'Tomato')!;
    t.eq(customTomato.stockKg, 120, 'Respects custom simulated stock level overrides (Tomato -> 120 kg)');
    t.eq(typeof estimate.topProfitCommodity, 'string', 'Identifies top earning commodity');
  });

  // --- SUITE 7: Honest Mandi Snapshot, Filtering & Staleness Guard ---
  await runner.suite('7. Honest Mandi Snapshot, Cache & Staleness Guard', async (t) => {
    const parsedDmy = parseArrivalDateMs('11/09/2026');
    const parsedYmd = parseArrivalDateMs('2026-09-11');
    t.eq(parsedDmy, parsedYmd, 'Parses DD/MM/YYYY and YYYY-MM-DD arrival dates identically');
    t.eq(parseArrivalDateMs('not-a-date'), null, 'Returns null for invalid arrival date strings');
    t.eq(isArrivalDateStale(MANDI_SNAPSHOT_DATE, 2), true, `Flags static snapshot (${MANDI_SNAPSHOT_DATE}) as stale (>2 days old)`);

    const todayIso = new Date().toISOString().slice(0, 10);
    t.eq(isArrivalDateStale(todayIso, 2), false, 'Marks today arrival date as fresh');

    const refRes = await fetchMandiPricesWithCache({
      state: 'Tamil Nadu',
      market: 'Koyambedu',
      limit: 2,
      offset: 0
    });
    t.eq(refRes.isLive, false, 'Reports isLive=false when serving reference snapshot without API key');
    t.assert(
      refRes.dataNote.toLowerCase().includes('reference snapshot'),
      'Includes honest dataNote explaining data is a reference snapshot'
    );
    t.eq(refRes.source, 'Real-Time Tamil Nadu Mandi Feed', 'Keeps source field unchanged for backward compatibility');
    t.inRange(refRes.records.length, 1, 2, 'Enforces market filter and limit cap cleanly');
    t.eq(refRes.arrivalDate, MANDI_SNAPSHOT_DATE, 'Reports real static snapshot arrivalDate without faking today');

    const pagedRes = await fetchMandiPricesWithCache({
      state: 'Tamil Nadu',
      market: 'Koyambedu',
      limit: 2,
      offset: 2
    });
    t.assert(
      pagedRes.records.length > 0 && pagedRes.records[0].commodity !== refRes.records[0].commodity,
      'Applies pagination offset cleanly on fallback dataset'
    );

    const cachedSecondCall = await fetchMandiPricesWithCache({
      state: 'Tamil Nadu',
      market: 'Koyambedu',
      limit: 2,
      offset: 0
    });
    t.eq(cachedSecondCall.updatedAt, refRes.updatedAt, 'Serves identical daily cached response without re-fetching');

    const cappedRes = await fetchMandiPricesWithCache({ state: 'Tamil Nadu', limit: 9999 });
    t.assert(cappedRes.records.length <= 100, 'Caps limit safely at <= 100 records');
  });

  // --- SUITE 8: Deterministic Property-Based Fuzzing (Seeded PRNG) ---
  await runner.suite('8. Fuzz: Property-Based Mandi Invariants (200 seeded scenarios)', (t) => {
    const SEED = 20260911;
    const rng = createRng(SEED);
    const commodities: CommodityType[] = ['Tomato', 'Onion', 'Potato', 'Brinjal', 'Cabbage', 'Carrot'];

    let pricingViolations = 0;
    let resqViolations = 0;
    let forecastViolations = 0;
    let upiViolations = 0;

    for (let i = 0; i < 50; i++) {
      const commodity = commodities[randomInt(rng, 0, commodities.length - 1)];

      // 8.1 Pricing stats invariants across 4 random markets
      const randomMandis: MandiPriceRecord[] = Array.from({ length: 4 }, (_, m) => {
        const minP = randomInt(rng, 10, 60);
        const maxP = minP + randomInt(rng, 2, 30);
        const modalP = randomInt(rng, minP, maxP);
        return {
          id: `fuzz_${i}_${m}`,
          state: 'Tamil Nadu',
          district: 'FuzzDistrict',
          market: `Mandi_${m}`,
          commodity,
          date: '2026-09-11',
          minPricePerKg: minP,
          maxPricePerKg: maxP,
          modalPricePerKg: modalP,
          arrivalTons: randomInt(rng, 10, 200)
        };
      });
      const stats = PricingEngine.getMandiStats(randomMandis, commodity);
      if (
        stats.min > stats.max ||
        stats.mean < stats.min ||
        stats.mean > stats.max ||
        stats.modal < stats.min ||
        stats.modal > stats.max ||
        stats.stdDev < 0
      ) {
        pricingViolations += 1;
      }

      // 8.2 ResQ markdown bounds + monotonicity as market close approaches
      const unsoldKg = randomInt(rng, 6, 90);
      const retailPrice = randomInt(rng, 20, 120);
      const vendor: VendorProfile = {
        id: 'fuzz_vendor',
        name: 'Fuzz Stall',
        phone: '9840000000',
        marketName: 'Koyambedu',
        stallNumber: '#1',
        upiId: 'fuzz@okaxis',
        closingTimeStr: '20:00',
        marketClosingHour: 20
      };
      const logs: DailyStockLog[] = [
        { id: `fl_${i}`, date: '2026-09-11', commodity, receivedKg: unsoldKg + 20, soldKg: 20, unsoldKg, wasteKg: 0 }
      ];
      const earlyHour = 15 + rng() * 2; // 3 PM – 5 PM
      const lateHour = 18.5 + rng() * 1.4; // 6:30 PM – 7:54 PM
      const prices = { Tomato: retailPrice, Onion: retailPrice, Potato: retailPrice, Brinjal: retailPrice, Cabbage: retailPrice, Carrot: retailPrice };
      const earlyAlert = ResQService.detectSurplusAlerts(logs, prices, vendor, earlyHour)[0];
      const lateAlert = ResQService.detectSurplusAlerts(logs, prices, vendor, lateHour)[0];
      if (
        !earlyAlert ||
        !lateAlert ||
        earlyAlert.discountPercent < 15 ||
        earlyAlert.discountPercent > 45 ||
        lateAlert.discountPercent < earlyAlert.discountPercent ||
        lateAlert.suggestedMarkdownPrice > retailPrice
      ) {
        resqViolations += 1;
      }

      // 8.3 Forecast additivity & non-negativity
      const bulkKg = randomInt(rng, 0, 40);
      const alpha = 0.1 + rng() * 0.8;
      const fuzzLogs: DailyStockLog[] = Array.from({ length: randomInt(rng, 1, 7) }, (_, d) => {
        const sold = randomInt(rng, 10, 120);
        return { id: `d_${i}_${d}`, date: `2026-09-0${d + 1}`, commodity, receivedKg: sold + 5, soldKg: sold, unsoldKg: 3, wasteKg: 2 };
      });
      const fuzzBulk: BulkOrderBoardItem[] = [
        {
          id: `b_${i}`,
          institutionName: 'Fuzz Hostel',
          institutionType: 'Hostel',
          commodity,
          dailyRequirementKg: bulkKg,
          weeklySchedule: 'Daily',
          targetPricePerKg: 30,
          contactPerson: 'Manager',
          contactPhone: '9840000001',
          location: 'Nearby',
          claimedByVendor: true,
          notes: ''
        }
      ];
      const fc = ForecastEngine.calculateForecast(commodity, fuzzLogs, fuzzBulk, alpha);
      if (fc.walkInForecastKg < 0 || fc.totalForecastKg !== fc.walkInForecastKg + fc.precommittedBulkKg) {
        forecastViolations += 1;
      }

      // 8.4 UPI URI formatting invariant
      const due = randomInt(rng, 1, 25000);
      const fuzzCustomer: KhataCustomer = {
        id: `c_${i}`,
        name: `Buyer ${i}`,
        phone: '9840000002',
        totalDue: due,
        creditLimit: due + 1000,
        lastPurchaseDate: '2026-09-11',
        riskScore: 10,
        riskLevel: 'Low',
        onTimePaymentRatio: 1,
        notes: '',
        transactions: []
      };
      const uri = KhataService.generateUpiUrl(fuzzCustomer, vendor);
      if (!uri.startsWith('upi://pay?') || !uri.includes(`am=${due.toFixed(2)}`)) {
        upiViolations += 1;
      }
    }

    t.note(`Seeded PRNG (${SEED}): verified 200 randomized market invariants across 4 engines`);
    t.eq(pricingViolations, 0, 'Pricing invariants hold (min <= mean/modal <= max, stdDev >= 0) across 50 random markets');
    t.eq(resqViolations, 0, 'ResQ markdown bounds [15%-45%] and closing-time monotonicity hold across 50 scenarios');
    t.eq(forecastViolations, 0, 'Forecast non-negativity & bulk additivity hold across 50 random histories');
    t.eq(upiViolations, 0, 'NPCI UPI URI encoding holds exact 2-decimal amount across 50 random ledgers');
  });

  // --- SUITE 9: End-to-End Full Market Day + 14-Day SES Backtest ---
  await runner.suite('9. E2E Full Market Day & 14-Day SES Backtest Benchmark', (t) => {
    const vendor: VendorProfile = {
      id: 'koyambedu_stall_7',
      name: 'Murugan Produce',
      phone: '9840123456',
      marketName: 'Koyambedu Market',
      stallNumber: 'Stall #7',
      upiId: 'murugan.produce@okaxis',
      closingTimeStr: '20:00',
      marketClosingHour: 20
    };

    // 05:30 AM — Tamil voice arrival log
    const arrivalVoice = parseSpokenStockEntry('தக்காளி வரவு 60 கிலோ விற்பனை 44 கிலோ கழிவு 2 கிலோ');
    const dayLog: DailyStockLog = {
      id: 'day_log_1',
      date: '2026-09-14',
      commodity: arrivalVoice.detectedCommodity || 'Tomato',
      receivedKg: arrivalVoice.receivedKg || 0,
      soldKg: arrivalVoice.soldKg || 0,
      unsoldKg: arrivalVoice.unsoldKg || 0,
      wasteKg: arrivalVoice.wasteKg || 0
    };
    t.eq(dayLog.unsoldKg, 14, '05:30 AM: Voice entry balances 60 received - 44 sold - 2 waste = 14 kg unsold');

    // 09:00 AM — Price fairness check against Tamil Nadu mandi snapshot
    const tomatoStats = PricingEngine.getMandiStats(CACHED_TN_MANDI_PRICES, 'Tomato');
    const stallPrice = tomatoStats.modal + 2;
    const priceCheck = PricingEngine.evaluateVendorPrice(stallPrice, 'Tomato', CACHED_TN_MANDI_PRICES);
    t.eq(priceCheck.isOutlier, false, `09:00 AM: Stall price ₹${stallPrice}/kg sits within fair wholesale corridor`);

    // 02:00 PM — Credit sale + UPI payment link generation
    const messCustomer: KhataCustomer = {
      id: 'mess_1',
      name: 'Annapoorna Mess',
      phone: '9840999888',
      totalDue: 680,
      creditLimit: 5000,
      lastPurchaseDate: '2026-09-14',
      riskScore: 15,
      riskLevel: 'Low',
      onTimePaymentRatio: 0.92,
      notes: 'Daily tomato buyer',
      transactions: [{ id: 'tx_day', date: '2026-09-14', type: 'CREDIT', amount: 680, itemsDescription: '20kg Tomato' }]
    };
    const upi = KhataService.generateUpiUrl(messCustomer, vendor);
    t.assert(upi.includes('am=680.00'), '02:00 PM: Generated exact ₹680.00 UPI settlement link for Annapoorna Mess');

    // 06:30 PM — ResQ surplus alert for remaining 14 kg unsold tomatoes
    const alerts = ResQService.detectSurplusAlerts(
      [dayLog],
      { Tomato: 34, Onion: 40, Potato: 32, Brinjal: 30, Cabbage: 24, Carrot: 52 },
      vendor,
      18.5
    );
    t.eq(alerts.length, 1, '06:30 PM: Triggers ResQ markdown clearance alert for 14 kg surplus tomatoes');
    t.eq(alerts[0].urgency, 'high', '06:30 PM: Escalates urgency to high with 1.5h until market close');

    // 08:30 PM — Real 14-day SES Backtest vs Naive "yesterday" baseline on VENDOR_NOTEBOOK_14_DAY_SALES
    const notebook = VENDOR_NOTEBOOK_14_DAY_SALES;
    let sesAbsPctErrSum = 0;
    let naiveAbsPctErrSum = 0;
    let evaluatedDays = 0;

    for (let i = 3; i < notebook.length; i++) {
      const history: DailyStockLog[] = notebook.slice(0, i).map((entry) => ({
        id: `nb_${entry.dayNumber}`,
        date: entry.date,
        commodity: entry.commodity,
        receivedKg: entry.receivedKg,
        soldKg: entry.soldKg,
        unsoldKg: entry.unsoldKg,
        wasteKg: entry.wasteKg
      }));
      const actual = notebook[i].soldKg;
      const yesterday = notebook[i - 1].soldKg;
      const forecast = ForecastEngine.calculateForecast('Tomato', history, [], 0.45).walkInForecastKg;

      if (actual > 0) {
        sesAbsPctErrSum += Math.abs(actual - forecast) / actual;
        naiveAbsPctErrSum += Math.abs(actual - yesterday) / actual;
        evaluatedDays += 1;
      }
    }

    const sesMape = Math.round((sesAbsPctErrSum / evaluatedDays) * 1000) / 10;
    const naiveMape = Math.round((naiveAbsPctErrSum / evaluatedDays) * 1000) / 10;

    t.note(
      `14-Day Tomato Notebook Backtest (${evaluatedDays} days): SES (α=0.45) MAPE = ${sesMape}% vs Naive "yesterday" MAPE = ${naiveMape}%`
    );
    t.inRange(sesMape, 0, 40, `08:30 PM: SES backtest produces bounded real-world error (MAPE ${sesMape}%)`);
    t.inRange(naiveMape, 0, 50, `08:30 PM: Naive baseline computes comparable reference error (MAPE ${naiveMape}%)`);
    t.eq(evaluatedDays, notebook.length - 3, '08:30 PM: Evaluated all 11 out-of-sample days from 14-day vendor notebook');
  });

  // --- SUITE 10: WhatsApp Cloud API Webhook (Mocked, Zero-Network) ---
  await runner.suite('10. WhatsApp Cloud API Webhook (Mocked Security & Flows)', async (t) => {
    const baseConfig: WhatsAppConfig = {
      enabled: true,
      verifyToken: 'test-verify-token',
      appSecret: 'test-app-secret-12345',
      accessToken: 'test-access-token',
      phoneNumberId: '1234567890'
    };
    const silentLogger = { warn: () => {}, error: () => {} };
    const FIXED_NOW = Date.parse('2026-09-15T06:00:00.000Z');

    const createMockStore = (vendorMap: Record<string, string> = { '9840123456': 'uid_vendor_1' }) => {
      const processedEvents = new Set<string>();
      const savedLogs: Array<{ uid: string; log: WhatsAppStockLogRecord }> = [];
      const store: WhatsAppStore = {
        async hasProcessedEvent(id) {
          return processedEvents.has(id);
        },
        async markEventProcessed(id) {
          processedEvents.add(id);
        },
        async findVendorUidByPhone(last10) {
          return vendorMap[last10] || null;
        },
        async saveStockLog(uid, log) {
          savedLogs.push({ uid, log });
        },
        async getRecentStockLogs() {
          return [
            { id: 'h1', date: '2026-09-12', commodity: 'Tomato', receivedKg: 50, soldKg: 42, unsoldKg: 6, wasteKg: 2 },
            { id: 'h2', date: '2026-09-13', commodity: 'Tomato', receivedKg: 48, soldKg: 44, unsoldKg: 3, wasteKg: 1 }
          ];
        }
      };
      return { store, processedEvents, savedLogs };
    };

    const createMockFetch = (opts?: { audioBytes?: number; mediaFileSize?: number }) => {
      const replies: Array<{ to: string; body: string }> = [];
      const authHeadersSeen: string[] = [];
      const audioBytes = opts?.audioBytes ?? 128;

      const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        const headers = (init?.headers || {}) as Record<string, string>;
        if (headers.Authorization) authHeadersSeen.push(headers.Authorization);

        if (url.includes('/messages')) {
          const parsedBody = JSON.parse(String(init?.body || '{}'));
          replies.push({ to: parsedBody.to, body: parsedBody.text?.body || '' });
          return new Response(JSON.stringify({ messages: [{ id: 'wamid.reply.1' }] }), {
            status: 200,
            headers: { 'content-type': 'application/json' }
          });
        }

        if (url.startsWith('https://graph.facebook.com/v21.0/media_')) {
          return new Response(
            JSON.stringify({
              url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/mock.ogg',
              mime_type: 'audio/ogg; codecs=opus',
              file_size: opts?.mediaFileSize ?? audioBytes
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }

        if (url.startsWith('https://lookaside.fbsbx.com/')) {
          const buf = Buffer.alloc(audioBytes, 0x4f);
          return new Response(buf, {
            status: 200,
            headers: {
              'content-type': 'audio/ogg',
              'content-length': String(audioBytes)
            }
          });
        }

        return new Response('Not Found', { status: 404 });
      }) as typeof fetch;

      return { fetchFn, replies, authHeadersSeen };
    };

    const makePayload = (msg: Record<string, any>): WhatsAppWebhookPayload => ({
      object: 'whatsapp_business_account',
      entry: [{ changes: [{ value: { messages: [msg as any] } }] }]
    });

    // 10.1 GET challenge verification
    const okChallenge = verifyWhatsAppChallenge('subscribe', 'test-verify-token', '1158201444', 'test-verify-token');
    t.eq(okChallenge.status, 200, 'GET webhook verification accepts matching subscribe token');
    t.eq(okChallenge.body, '1158201444', 'GET webhook verification echoes hub.challenge');

    const badChallenge = verifyWhatsAppChallenge('subscribe', 'wrong-token', '1158201444', 'test-verify-token');
    t.eq(badChallenge.status, 403, 'GET webhook verification rejects mismatched token with 403');

    const missingSecretChallenge = verifyWhatsAppChallenge('subscribe', 'any', '1158201444', '');
    t.eq(missingSecretChallenge.status, 503, 'GET webhook verification returns 503 when verify token unset');

    // 10.2 HMAC SHA-256 X-Hub-Signature-256 verification
    const rawBody = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', entry: [] }), 'utf8');
    const validSig = 'sha256=' + crypto.createHmac('sha256', baseConfig.appSecret).update(rawBody).digest('hex');
    t.eq(verifyWhatsAppSignature(rawBody, validSig, baseConfig.appSecret), true, 'HMAC signature check passes on exact raw body');
    const tamperedBody = Buffer.from(JSON.stringify({ object: 'tampered', entry: [] }), 'utf8');
    t.eq(verifyWhatsAppSignature(tamperedBody, validSig, baseConfig.appSecret), false, 'HMAC signature check rejects tampered body');
    t.eq(verifyWhatsAppSignature(rawBody, undefined, baseConfig.appSecret), false, 'HMAC signature check rejects missing signature header');

    // 10.3 Phone normalization & masking
    t.eq(normalizePhoneLast10('+91 98401-23456'), '9840123456', 'Normalizes formatted +91 phone number to last 10 digits');
    t.eq(maskPhone('+919840123456'), '******3456', 'Masks phone number in logs leaving only last 4 digits');

    // 10.4 Audio voice note (Tamil) -> download OGG -> transcribe -> save -> reply in Tamil
    {
      const { store, savedLogs } = createMockStore();
      const { fetchFn, replies, authHeadersSeen } = createMockFetch();
      const res = await processWhatsAppWebhookPayload(
        makePayload({
          id: 'wamid.audio.1',
          from: '919840123456',
          type: 'audio',
          audio: { id: 'media_101', mime_type: 'audio/ogg', duration: 12 }
        }),
        {
          config: baseConfig,
          store,
          fetchFn,
          now: () => FIXED_NOW,
          logger: silentLogger,
          transcribe: async (_b64, mime) => {
            t.eq(mime, 'audio/ogg', 'Passes audio/ogg MIME type to transcribeAudioVoice');
            return { transcript: 'தக்காளி வரவு 50 கிலோ கழிவு 2 கிலோ' };
          }
        },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(res.processed, 1, 'Processes Tamil voice note end-to-end');
      t.eq(savedLogs.length, 1, 'Saves one StockLogItem record for Tamil voice note');
      t.eq(savedLogs[0].uid, 'uid_vendor_1', 'Writes stock log under matched vendor uid');
      t.eq(savedLogs[0].log.commodity, 'Tomato', 'Maps தக்காளி to Tomato commodity');
      t.eq(savedLogs[0].log.arrivedKg, 50, 'Saves arrivedKg=50 matching schema');
      t.eq(savedLogs[0].log.soldKg, 41, 'Uses parseSpokenStockEntry default ~85% sell-through estimate (soldKg=41)');
      t.eq(savedLogs[0].log.wasteKg, 2, 'Saves wasteKg=2 matching schema');
      t.eq(savedLogs[0].log.unsoldKg, 7, 'Balances unsoldKg=7 (50 - 41 - 2) matching existing voice parser');
      t.assert(
        authHeadersSeen.every((h) => h === `Bearer ${baseConfig.accessToken}`),
        'Sends Bearer WHATSAPP_ACCESS_TOKEN on Graph API media & reply calls'
      );
      t.assert(
        replies.length === 1 && replies[0].body.includes('கேட்டது:') && replies[0].body.includes('வரவு: 50 கிலோ'),
        'Replies in Tamil with transcript, kg breakdown, and tip'
      );
    }

    // 10.5 Text message (English) -> parse -> save -> reply in English
    {
      const { store, savedLogs } = createMockStore();
      const { fetchFn, replies } = createMockFetch();
      const res = await processWhatsAppWebhookPayload(
        makePayload({
          id: 'wamid.text.1',
          from: '+91 98401 23456',
          type: 'text',
          text: { body: 'Onion arrival 40 kg sold 30 kg waste 2 kg' }
        }),
        { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(res.processed, 1, 'Processes English text message');
      t.eq(savedLogs[0]?.log.commodity, 'Onion', 'Detects Onion commodity from text');
      t.eq(savedLogs[0]?.log.unsoldKg, 8, 'Balances 40 arrival - 30 sold - 2 waste = 8 kg unsold');
      t.assert(
        replies.length === 1 && replies[0].body.includes('Heard:') && replies[0].body.includes('Unsold: 8 kg'),
        'Replies in English with summary and forecast tip'
      );
    }

    // 10.6 Unknown sender number -> bilingual register prompt, no stock log
    {
      const { store, savedLogs } = createMockStore({});
      const { fetchFn, replies } = createMockFetch();
      const res = await processWhatsAppWebhookPayload(
        makePayload({
          id: 'wamid.unknown.1',
          from: '919999988888',
          type: 'text',
          text: { body: 'Tomato arrival 20 kg' }
        }),
        { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(res.unknownVendors, 1, 'Flags unregistered sender as unknownVendors');
      t.eq(savedLogs.length, 0, 'Does not save stock log for unknown sender');
      t.assert(
        replies[0]?.body.includes('Register in SanthAI app first') && replies[0]?.body.includes('முதலில் SanthAI'),
        'Sends bilingual registration prompt for unknown number'
      );
    }

    // 10.7 Duplicate message ID (Meta retry) -> idempotent skip
    {
      const { store, savedLogs } = createMockStore();
      const { fetchFn, replies } = createMockFetch();
      const limiter = new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR);
      const dupPayload = makePayload({
        id: 'wamid.dup.1',
        from: '919840123456',
        type: 'text',
        text: { body: 'Tomato arrival 30 kg waste 1 kg' }
      });
      await processWhatsAppWebhookPayload(dupPayload, { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger }, limiter);
      const retryRes = await processWhatsAppWebhookPayload(dupPayload, { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger }, limiter);
      t.eq(retryRes.skippedDuplicates, 1, 'Skips duplicate Meta retry message ID');
      t.eq(savedLogs.length, 1, 'Writes stock log only once across duplicate webhook deliveries');
      t.eq(replies.length, 1, 'Sends WhatsApp reply only once across duplicate webhook deliveries');
    }

    // 10.8 Unsupported message type -> help text
    {
      const { store, savedLogs } = createMockStore();
      const { fetchFn, replies } = createMockFetch();
      const res = await processWhatsAppWebhookPayload(
        makePayload({ id: 'wamid.sticker.1', from: '919840123456', type: 'sticker' }),
        { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(res.processed, 1, 'Handles unsupported sticker message gracefully');
      t.eq(savedLogs.length, 0, 'Does not write stock log for unsupported message type');
      t.assert(replies[0]?.body.includes('Send a voice note or text'), 'Replies with short bilingual usage help text');
    }

    // 10.9 Audio duration & size limits reject before calling transcribe
    {
      const { store } = createMockStore();
      const { fetchFn, replies } = createMockFetch();
      let transcribeCalled = false;
      const longRes = await processWhatsAppWebhookPayload(
        makePayload({
          id: 'wamid.long.1',
          from: '919840123456',
          type: 'audio',
          audio: { id: 'media_long', duration: WHATSAPP_MAX_AUDIO_DURATION_SEC + 15 }
        }),
        {
          config: baseConfig,
          store,
          fetchFn,
          now: () => FIXED_NOW,
          logger: silentLogger,
          transcribe: async () => {
            transcribeCalled = true;
            return { transcript: '' };
          }
        },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(longRes.processed, 1, 'Handles overly long audio note without throwing');
      t.eq(transcribeCalled, false, 'Does not invoke transcribe when duration exceeds 120s');
      t.assert(replies[0]?.body.includes('too long'), 'Notifies vendor when audio duration exceeds 120s');

      const largeFetch = createMockFetch({ audioBytes: 128, mediaFileSize: WHATSAPP_MAX_AUDIO_BYTES + 1024 });
      const largeRes = await processWhatsAppWebhookPayload(
        makePayload({
          id: 'wamid.large.1',
          from: '919840123456',
          type: 'audio',
          audio: { id: 'media_large', duration: 10 }
        }),
        {
          config: baseConfig,
          store,
          fetchFn: largeFetch.fetchFn,
          now: () => FIXED_NOW,
          logger: silentLogger,
          transcribe: async () => {
            transcribeCalled = true;
            return { transcript: '' };
          }
        },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(largeRes.errors, 1, 'Rejects audio exceeding 5 MB size cap');
      t.eq(transcribeCalled, false, 'Does not invoke transcribe when audio exceeds 5 MB');
      t.assert(largeFetch.replies[0]?.body.includes('5 MB'), 'Notifies vendor when audio exceeds 5 MB limit');
    }

    // 10.10 Per-sender rate limit (20 msgs/hour)
    {
      const { store } = createMockStore();
      const { fetchFn, replies } = createMockFetch();
      const limiter = new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR);
      for (let i = 1; i <= WHATSAPP_RATE_LIMIT_PER_HOUR; i++) {
        await processWhatsAppWebhookPayload(
          makePayload({ id: `wamid.rl.${i}`, from: '919840123456', type: 'sticker' }),
          { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger },
          limiter
        );
      }
      const blockedRes = await processWhatsAppWebhookPayload(
        makePayload({ id: 'wamid.rl.21', from: '919840123456', type: 'sticker' }),
        { config: baseConfig, store, fetchFn, now: () => FIXED_NOW, logger: silentLogger },
        limiter
      );
      t.eq(blockedRes.rejectedRateLimit, 1, 'Blocks 21st message within 1 hour per sender');
      t.assert(replies[replies.length - 1]?.body.includes('Rate limit reached'), 'Sends rate limit notice on 21st message');
    }

    // 10.11 Transcription failure fallback
    {
      const { store, savedLogs } = createMockStore();
      const { fetchFn, replies } = createMockFetch();
      const res = await processWhatsAppWebhookPayload(
        makePayload({
          id: 'wamid.err.1',
          from: '919840123456',
          type: 'audio',
          audio: { id: 'media_err', duration: 8 }
        }),
        {
          config: baseConfig,
          store,
          fetchFn,
          now: () => FIXED_NOW,
          logger: silentLogger,
          transcribe: async () => {
            throw new Error('Upstream audio error');
          }
        },
        new SenderRateLimiter(WHATSAPP_RATE_LIMIT_PER_HOUR)
      );
      t.eq(res.errors, 1, 'Catches transcription error cleanly without crashing webhook');
      t.eq(savedLogs.length, 0, 'Does not write partial stock log on transcription failure');
      t.assert(
        replies[0]?.body.includes('Could not understand, please try again') && replies[0]?.body.includes('புரியவில்லை'),
        'Replies with bilingual retry message on failure'
      );
    }
  });

  const exitCode = runner.reportAndGetExitCode();
  process.exit(exitCode);
}

main().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
