import { User } from 'firebase/auth';
import { auth } from './firebase';
import {
  BulkOrderBoardItem,
  CommodityType,
  DailyStockLog,
  KhataCustomer,
  KhataTransaction,
  ResQLotItem,
  VendorProfile,
} from '../types';

export interface SqlWorkspacePayload {
  profile: VendorProfile | null;
  vendorPrices: Record<string, number> | null;
  stockLogs: DailyStockLog[];
  khataCustomers: KhataCustomer[];
  bulkOrders: BulkOrderBoardItem[];
  resqListings: ResQLotItem[];
}

// Keep Firebase ID token strictly in memory (never in localStorage)
let inMemoryIdToken: string | null = null;

export class SqlSyncService {
  /**
   * Updates the in-memory Firebase ID token when auth state changes.
   * Only Google/non-anonymous authenticated sessions obtain a backend token.
   */
  public static async setSessionUser(user: User | null): Promise<string | null> {
    if (!user || user.isAnonymous) {
      inMemoryIdToken = null;
      return null;
    }
    try {
      inMemoryIdToken = await user.getIdToken();
      return inMemoryIdToken;
    } catch (err) {
      console.warn('[SanthAI] Failed to obtain auth token:', err);
      inMemoryIdToken = null;
      return null;
    }
  }

  public static clearSessionToken(): void {
    inMemoryIdToken = null;
  }

  private static async getAuthToken(): Promise<string | null> {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      return null;
    }
    try {
      inMemoryIdToken = await user.getIdToken();
      return inMemoryIdToken;
    } catch {
      return inMemoryIdToken;
    }
  }

  private static async authFetch<T>(
    url: string,
    options: RequestInit = {}
  ): Promise<T | null> {
    const token = await this.getAuthToken();
    if (!token) return null;

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      if (!response.ok) {
        return null;
      }
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }

  public static async fetchWorkspace(): Promise<SqlWorkspacePayload | null> {
    const data = await this.authFetch<{ status: string; workspace: SqlWorkspacePayload }>(
      '/api/workspace',
      { method: 'GET' }
    );
    return data?.workspace ?? null;
  }

  public static async syncWorkspace(payload: {
    profile?: VendorProfile;
    vendorPrices?: Record<CommodityType, number>;
    stockLogs?: DailyStockLog[];
    khataCustomers?: KhataCustomer[];
    bulkOrders?: BulkOrderBoardItem[];
    resqListings?: ResQLotItem[];
  }): Promise<SqlWorkspacePayload | null> {
    const data = await this.authFetch<{ status: string; workspace: SqlWorkspacePayload }>(
      '/api/workspace/sync',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return data?.workspace ?? null;
  }

  public static async saveProfile(
    profile: VendorProfile,
    vendorPrices?: Record<CommodityType, number>
  ): Promise<boolean> {
    const res = await this.authFetch<{ status: string }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({ profile, vendorPrices }),
    });
    return res?.status === 'ok';
  }

  public static async saveStockLog(log: DailyStockLog): Promise<boolean> {
    const res = await this.authFetch<{ status: string }>('/api/stock-logs', {
      method: 'POST',
      body: JSON.stringify({ log }),
    });
    return res?.status === 'ok';
  }

  public static async saveKhataCustomer(customer: KhataCustomer): Promise<boolean> {
    const res = await this.authFetch<{ status: string }>('/api/khata/customers', {
      method: 'POST',
      body: JSON.stringify({ customer }),
    });
    return res?.status === 'ok';
  }

  public static async saveKhataTransaction(
    customerId: string,
    tx: KhataTransaction,
    metrics: {
      totalDue: number;
      riskScore: number;
      riskLevel: string;
      onTimePaymentRatio: number;
      lastPurchaseDate?: string;
    }
  ): Promise<boolean> {
    const res = await this.authFetch<{ status: string }>('/api/khata/transactions', {
      method: 'POST',
      body: JSON.stringify({ customerId, transaction: tx, metrics }),
    });
    return res?.status === 'ok';
  }

  public static async saveBulkOrders(bulkOrders: BulkOrderBoardItem[]): Promise<boolean> {
    const res = await this.authFetch<{ status: string }>('/api/bulk-orders', {
      method: 'PUT',
      body: JSON.stringify({ bulkOrders }),
    });
    return res?.status === 'ok';
  }

  public static async saveResqListings(lots: ResQLotItem[]): Promise<boolean> {
    const res = await this.authFetch<{ status: string }>('/api/resq-listings', {
      method: 'PUT',
      body: JSON.stringify({ lots }),
    });
    return res?.status === 'ok';
  }
}
