import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  bulkOrders,
  khataCustomers,
  khataTransactions,
  resqListings,
  stockLogs,
  vendorProfiles,
} from './schema.ts';
import type {
  BulkOrderBoardItem,
  CommodityType,
  DailyStockLog,
  KhataCustomer,
  KhataTransaction,
  ResQLotItem,
  VendorProfile,
} from '../types/index.ts';

const DB_ERROR_MSG = 'Database operation failed. Please try again later.';

export async function getVendorWorkspaceData(uid: string) {
  try {
    const [profileRow] = await db
      .select()
      .from(vendorProfiles)
      .where(eq(vendorProfiles.userUid, uid));

    const stockRows = await db
      .select()
      .from(stockLogs)
      .where(eq(stockLogs.userUid, uid))
      .orderBy(asc(stockLogs.logDate), asc(stockLogs.id));

    const customerRows = await db
      .select()
      .from(khataCustomers)
      .where(eq(khataCustomers.userUid, uid))
      .orderBy(desc(khataCustomers.updatedAt), asc(khataCustomers.id));

    const txRows = await db
      .select()
      .from(khataTransactions)
      .where(eq(khataTransactions.userUid, uid))
      .orderBy(asc(khataTransactions.txDate), asc(khataTransactions.id));

    const bulkRows = await db
      .select()
      .from(bulkOrders)
      .where(eq(bulkOrders.userUid, uid))
      .orderBy(asc(bulkOrders.id));

    const resqRows = await db
      .select()
      .from(resqListings)
      .where(eq(resqListings.userUid, uid))
      .orderBy(desc(resqListings.createdAt));

    const txByCustomerId = new Map<number, KhataTransaction[]>();
    for (const row of txRows) {
      const list = txByCustomerId.get(row.customerId) ?? [];
      list.push({
        id: row.clientTxId,
        date: row.txDate,
        type: row.type === 'PAYMENT' ? 'PAYMENT' : 'CREDIT',
        amount: row.amount,
        ...(row.itemsDescription ? { itemsDescription: row.itemsDescription } : {}),
        ...(row.dueDate ? { dueDate: row.dueDate } : {}),
        ...(row.daysDelayed !== null && row.daysDelayed !== undefined
          ? { daysDelayed: row.daysDelayed }
          : {}),
      });
      txByCustomerId.set(row.customerId, list);
    }

    const mappedProfile: VendorProfile | null = profileRow
      ? {
          id: uid,
          name: profileRow.name,
          phone: profileRow.phone,
          marketName: profileRow.marketName,
          ...(profileRow.marketComplex ? { marketComplex: profileRow.marketComplex } : {}),
          stallNumber: profileRow.stallNumber,
          upiId: profileRow.upiId,
          closingTimeStr: profileRow.closingTimeStr,
          marketClosingHour: profileRow.marketClosingHour,
          isSimulatedAuth: false,
        }
      : null;

    const mappedStockLogs: DailyStockLog[] = stockRows.map((r) => ({
      id: r.clientLogId,
      date: r.logDate,
      commodity: r.commodity as CommodityType,
      receivedKg: r.receivedKg,
      soldKg: r.soldKg,
      unsoldKg: r.unsoldKg,
      wasteKg: r.wasteKg,
      ...(r.vendorNotes ? { vendorNotes: r.vendorNotes } : {}),
    }));

    const mappedKhataCustomers: KhataCustomer[] = customerRows.map((c) => ({
      id: c.clientCustomerId,
      name: c.name,
      ...(c.nameTa ? { nameTa: c.nameTa } : {}),
      phone: c.phone,
      ...(c.customerType ? { type: c.customerType } : {}),
      totalDue: c.totalDue,
      creditLimit: c.creditLimit,
      lastPurchaseDate: c.lastPurchaseDate,
      riskScore: c.riskScore,
      riskLevel: (c.riskLevel as 'Low' | 'Medium' | 'High') || 'Low',
      onTimePaymentRatio: c.onTimePaymentRatio,
      notes: c.notes,
      transactions: txByCustomerId.get(c.id) ?? [],
    }));

    const mappedBulkOrders: BulkOrderBoardItem[] = bulkRows.map((b) => ({
      id: b.clientOrderId,
      institutionName: b.institutionName,
      institutionType: b.institutionType as BulkOrderBoardItem['institutionType'],
      commodity: b.commodity as CommodityType,
      dailyRequirementKg: b.dailyRequirementKg,
      weeklySchedule: b.weeklySchedule,
      targetPricePerKg: b.targetPricePerKg,
      contactPerson: b.contactPerson,
      contactPhone: b.contactPhone,
      location: b.location,
      claimedByVendor: b.claimedByVendor,
      notes: b.notes,
    }));

    const mappedResqListings = resqRows.map((r) => ({
      id: r.clientLotId,
      commodity: r.commodity as CommodityType,
      vendorName: r.vendorName,
      vendorStall: r.vendorStall,
      unsoldKg: r.unsoldKg,
      normalPricePerKg: r.normalPricePerKg,
      suggestedMarkdownPrice: r.suggestedMarkdownPrice,
      discountPercent: r.discountPercent,
      status: r.status as ResQLotItem['status'],
      ...(r.reservedBuyerName ? { reservedBuyerName: r.reservedBuyerName } : {}),
      ...(r.agreedPricePerKg !== null && r.agreedPricePerKg !== undefined
        ? { agreedPricePerKg: r.agreedPricePerKg }
        : {}),
      ...(r.settledAmount !== null && r.settledAmount !== undefined
        ? { settledAmount: r.settledAmount }
        : {}),
      ...(r.paymentStatus ? { paymentStatus: r.paymentStatus as 'pending' | 'settled' } : {}),
      marketClosesAt: r.marketClosesAt,
      potentialSavedRupees: r.potentialSavedRupees,
      createdAt: r.createdAt.getTime(),
    }));

    return {
      profile: mappedProfile,
      vendorPrices: profileRow?.vendorPrices ?? null,
      stockLogs: mappedStockLogs,
      khataCustomers: mappedKhataCustomers,
      bulkOrders: mappedBulkOrders,
      resqListings: mappedResqListings,
    };
  } catch (error) {
    console.error('Database query failed in getVendorWorkspaceData:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function upsertVendorProfile(
  uid: string,
  profile: Partial<VendorProfile>,
  vendorPrices?: Record<string, number>
) {
  try {
    const [existing] = await db
      .select()
      .from(vendorProfiles)
      .where(eq(vendorProfiles.userUid, uid));

    const name = profile.name || existing?.name || 'SanthAI Vendor';
    const phone = profile.phone ?? existing?.phone ?? '';
    const marketName = profile.marketName ?? existing?.marketName ?? '';
    const marketComplex = profile.marketComplex ?? existing?.marketComplex ?? null;
    const stallNumber = profile.stallNumber ?? existing?.stallNumber ?? '';
    const upiId = profile.upiId ?? existing?.upiId ?? '';
    const closingTimeStr = profile.closingTimeStr ?? existing?.closingTimeStr ?? '19:30';
    const marketClosingHour =
      profile.marketClosingHour ?? existing?.marketClosingHour ?? 19;
    const mergedPrices = vendorPrices ?? existing?.vendorPrices ?? null;

    const result = await db
      .insert(vendorProfiles)
      .values({
        userUid: uid,
        name,
        phone,
        marketName,
        marketComplex,
        stallNumber,
        upiId,
        closingTimeStr,
        marketClosingHour,
        vendorPrices: mergedPrices,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: vendorProfiles.userUid,
        set: {
          name,
          phone,
          marketName,
          marketComplex,
          stallNumber,
          upiId,
          closingTimeStr,
          marketClosingHour,
          ...(mergedPrices ? { vendorPrices: mergedPrices } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in upsertVendorProfile:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function upsertStockLog(uid: string, log: DailyStockLog) {
  try {
    const result = await db
      .insert(stockLogs)
      .values({
        clientLogId: log.id,
        userUid: uid,
        logDate: log.date,
        commodity: log.commodity,
        receivedKg: Number(log.receivedKg) || 0,
        soldKg: Number(log.soldKg) || 0,
        unsoldKg: Number(log.unsoldKg) || 0,
        wasteKg: Number(log.wasteKg) || 0,
        vendorNotes: log.vendorNotes ?? null,
      })
      .onConflictDoUpdate({
        target: [stockLogs.userUid, stockLogs.clientLogId],
        set: {
          logDate: log.date,
          commodity: log.commodity,
          receivedKg: Number(log.receivedKg) || 0,
          soldKg: Number(log.soldKg) || 0,
          unsoldKg: Number(log.unsoldKg) || 0,
          wasteKg: Number(log.wasteKg) || 0,
          vendorNotes: log.vendorNotes ?? null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in upsertStockLog:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function syncStockLogs(uid: string, logs: DailyStockLog[]) {
  try {
    for (const log of logs) {
      await upsertStockLog(uid, log);
    }
    return await db
      .select()
      .from(stockLogs)
      .where(eq(stockLogs.userUid, uid))
      .orderBy(asc(stockLogs.logDate), asc(stockLogs.id));
  } catch (error) {
    console.error('Database query failed in syncStockLogs:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function upsertKhataCustomer(uid: string, customer: KhataCustomer) {
  try {
    const [savedCustomer] = await db
      .insert(khataCustomers)
      .values({
        clientCustomerId: customer.id,
        userUid: uid,
        name: customer.name,
        nameTa: customer.nameTa ?? null,
        phone: customer.phone,
        customerType: customer.type ?? null,
        totalDue: Number(customer.totalDue) || 0,
        creditLimit: Number(customer.creditLimit) || 3000,
        lastPurchaseDate:
          customer.lastPurchaseDate || new Date().toISOString().split('T')[0],
        riskScore: Math.round(Number(customer.riskScore) || 20),
        riskLevel: customer.riskLevel || 'Low',
        onTimePaymentRatio: Number(customer.onTimePaymentRatio ?? 0.9),
        notes: customer.notes || '',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [khataCustomers.userUid, khataCustomers.clientCustomerId],
        set: {
          name: customer.name,
          nameTa: customer.nameTa ?? null,
          phone: customer.phone,
          customerType: customer.type ?? null,
          totalDue: Number(customer.totalDue) || 0,
          creditLimit: Number(customer.creditLimit) || 3000,
          lastPurchaseDate:
            customer.lastPurchaseDate || new Date().toISOString().split('T')[0],
          riskScore: Math.round(Number(customer.riskScore) || 20),
          riskLevel: customer.riskLevel || 'Low',
          onTimePaymentRatio: Number(customer.onTimePaymentRatio ?? 0.9),
          notes: customer.notes || '',
          updatedAt: new Date(),
        },
      })
      .returning();

    if (Array.isArray(customer.transactions) && customer.transactions.length > 0) {
      for (const tx of customer.transactions) {
        await db
          .insert(khataTransactions)
          .values({
            clientTxId: tx.id,
            customerId: savedCustomer.id,
            userUid: uid,
            txDate: tx.date,
            type: tx.type,
            amount: Number(tx.amount) || 0,
            itemsDescription: tx.itemsDescription ?? null,
            dueDate: tx.dueDate ?? null,
            daysDelayed:
              tx.daysDelayed !== undefined && tx.daysDelayed !== null
                ? Math.round(Number(tx.daysDelayed))
                : null,
          })
          .onConflictDoUpdate({
            target: [khataTransactions.customerId, khataTransactions.clientTxId],
            set: {
              txDate: tx.date,
              type: tx.type,
              amount: Number(tx.amount) || 0,
              itemsDescription: tx.itemsDescription ?? null,
              dueDate: tx.dueDate ?? null,
              daysDelayed:
                tx.daysDelayed !== undefined && tx.daysDelayed !== null
                  ? Math.round(Number(tx.daysDelayed))
                  : null,
            },
          });
      }
    }

    return savedCustomer;
  } catch (error) {
    console.error('Database query failed in upsertKhataCustomer:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function syncKhataCustomers(uid: string, customers: KhataCustomer[]) {
  try {
    for (const cust of customers) {
      await upsertKhataCustomer(uid, cust);
    }
    return customers.length;
  } catch (error) {
    console.error('Database query failed in syncKhataCustomers:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function addKhataTransactionRecord(
  uid: string,
  clientCustomerId: string,
  tx: KhataTransaction,
  updatedMetrics?: {
    totalDue: number;
    riskScore: number;
    riskLevel: string;
    onTimePaymentRatio: number;
    lastPurchaseDate?: string;
  }
) {
  try {
    const [customer] = await db
      .select()
      .from(khataCustomers)
      .where(
        and(
          eq(khataCustomers.userUid, uid),
          eq(khataCustomers.clientCustomerId, clientCustomerId)
        )
      );

    if (!customer) {
      return null;
    }

    const [savedTx] = await db
      .insert(khataTransactions)
      .values({
        clientTxId: tx.id,
        customerId: customer.id,
        userUid: uid,
        txDate: tx.date,
        type: tx.type,
        amount: Number(tx.amount) || 0,
        itemsDescription: tx.itemsDescription ?? null,
        dueDate: tx.dueDate ?? null,
        daysDelayed:
          tx.daysDelayed !== undefined && tx.daysDelayed !== null
            ? Math.round(Number(tx.daysDelayed))
            : null,
      })
      .onConflictDoUpdate({
        target: [khataTransactions.customerId, khataTransactions.clientTxId],
        set: {
          amount: Number(tx.amount) || 0,
          itemsDescription: tx.itemsDescription ?? null,
        },
      })
      .returning();

    if (updatedMetrics) {
      await db
        .update(khataCustomers)
        .set({
          totalDue: updatedMetrics.totalDue,
          riskScore: Math.round(updatedMetrics.riskScore),
          riskLevel: updatedMetrics.riskLevel,
          onTimePaymentRatio: updatedMetrics.onTimePaymentRatio,
          ...(updatedMetrics.lastPurchaseDate
            ? { lastPurchaseDate: updatedMetrics.lastPurchaseDate }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(khataCustomers.id, customer.id));
    }

    return savedTx;
  } catch (error) {
    console.error('Database query failed in addKhataTransactionRecord:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function syncBulkOrders(uid: string, orders: BulkOrderBoardItem[]) {
  try {
    for (const order of orders) {
      await db
        .insert(bulkOrders)
        .values({
          clientOrderId: order.id,
          userUid: uid,
          institutionName: order.institutionName,
          institutionType: order.institutionType,
          commodity: order.commodity,
          dailyRequirementKg: Number(order.dailyRequirementKg) || 1,
          weeklySchedule: order.weeklySchedule,
          targetPricePerKg: Number(order.targetPricePerKg) || 0,
          contactPerson: order.contactPerson,
          contactPhone: order.contactPhone,
          location: order.location,
          claimedByVendor: Boolean(order.claimedByVendor),
          notes: order.notes || '',
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [bulkOrders.userUid, bulkOrders.clientOrderId],
          set: {
            institutionName: order.institutionName,
            institutionType: order.institutionType,
            commodity: order.commodity,
            dailyRequirementKg: Number(order.dailyRequirementKg) || 1,
            weeklySchedule: order.weeklySchedule,
            targetPricePerKg: Number(order.targetPricePerKg) || 0,
            contactPerson: order.contactPerson,
            contactPhone: order.contactPhone,
            location: order.location,
            claimedByVendor: Boolean(order.claimedByVendor),
            notes: order.notes || '',
            updatedAt: new Date(),
          },
        });
    }
    return orders.length;
  } catch (error) {
    console.error('Database query failed in syncBulkOrders:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function syncResqListings(uid: string, lots: ResQLotItem[]) {
  try {
    for (const lot of lots) {
      await db
        .insert(resqListings)
        .values({
          clientLotId: lot.id,
          userUid: uid,
          commodity: lot.commodity,
          vendorName: lot.vendorName,
          vendorStall: lot.vendorStall,
          unsoldKg: Number(lot.unsoldKg) || 0,
          normalPricePerKg: Number(lot.normalPricePerKg) || 0,
          suggestedMarkdownPrice: Number(lot.suggestedMarkdownPrice) || 0,
          discountPercent: Math.round(Number(lot.discountPercent) || 0),
          status: lot.status || 'available',
          reservedBuyerName: lot.reservedBuyerName ?? null,
          agreedPricePerKg: lot.agreedPricePerKg ?? null,
          settledAmount: lot.settledAmount ?? null,
          paymentStatus: lot.paymentStatus ?? null,
          marketClosesAt: lot.marketClosesAt || '19:30',
          potentialSavedRupees: Number(lot.potentialSavedRupees) || 0,
        })
        .onConflictDoUpdate({
          target: [resqListings.userUid, resqListings.clientLotId],
          set: {
            unsoldKg: Number(lot.unsoldKg) || 0,
            normalPricePerKg: Number(lot.normalPricePerKg) || 0,
            suggestedMarkdownPrice: Number(lot.suggestedMarkdownPrice) || 0,
            discountPercent: Math.round(Number(lot.discountPercent) || 0),
            status: lot.status || 'available',
            reservedBuyerName: lot.reservedBuyerName ?? null,
            agreedPricePerKg: lot.agreedPricePerKg ?? null,
            settledAmount: lot.settledAmount ?? null,
            paymentStatus: lot.paymentStatus ?? null,
            potentialSavedRupees: Number(lot.potentialSavedRupees) || 0,
          },
        });
    }
    return lots.length;
  } catch (error) {
    console.error('Database query failed in syncResqListings:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}
