import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Authenticated Firebase users mapped by Firebase Auth UID
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().default(''),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Vendor stall profile & pricing preferences (1:1 with user)
export const vendorProfiles = pgTable('vendor_profiles', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .unique()
    .references(() => users.uid, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  marketName: text('market_name').notNull().default(''),
  marketComplex: text('market_complex'),
  stallNumber: text('stall_number').notNull().default(''),
  upiId: text('upi_id').notNull().default(''),
  closingTimeStr: text('closing_time_str').notNull().default('19:30'),
  marketClosingHour: integer('market_closing_hour').notNull().default(19),
  vendorPrices: jsonb('vendor_prices').$type<Record<string, number>>(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Daily arrival, sales, unsold & waste logs (1:N with user)
export const stockLogs = pgTable(
  'stock_logs',
  {
    id: serial('id').primaryKey(),
    clientLogId: text('client_log_id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    logDate: text('log_date').notNull(), // YYYY-MM-DD
    commodity: text('commodity').notNull(),
    receivedKg: doublePrecision('received_kg').notNull(),
    soldKg: doublePrecision('sold_kg').notNull(),
    unsoldKg: doublePrecision('unsold_kg').notNull(),
    wasteKg: doublePrecision('waste_kg').notNull(),
    vendorNotes: text('vendor_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('stock_logs_user_client_idx').on(table.userUid, table.clientLogId),
  ]
);

// Digital Khata credit customers (1:N with user)
export const khataCustomers = pgTable(
  'khata_customers',
  {
    id: serial('id').primaryKey(),
    clientCustomerId: text('client_customer_id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameTa: text('name_ta'),
    phone: text('phone').notNull(),
    customerType: text('customer_type'),
    totalDue: doublePrecision('total_due').notNull().default(0),
    creditLimit: doublePrecision('credit_limit').notNull().default(3000),
    lastPurchaseDate: text('last_purchase_date').notNull(),
    riskScore: integer('risk_score').notNull().default(20),
    riskLevel: text('risk_level').notNull().default('Low'),
    onTimePaymentRatio: doublePrecision('on_time_payment_ratio').notNull().default(0.9),
    notes: text('notes').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('khata_customers_user_client_idx').on(table.userUid, table.clientCustomerId),
  ]
);

// Relational Khata credit & payment transactions (1:N with khata_customers)
export const khataTransactions = pgTable(
  'khata_transactions',
  {
    id: serial('id').primaryKey(),
    clientTxId: text('client_tx_id').notNull(),
    customerId: integer('customer_id')
      .notNull()
      .references(() => khataCustomers.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    txDate: text('tx_date').notNull(),
    type: text('type').notNull(), // 'CREDIT' | 'PAYMENT'
    amount: doublePrecision('amount').notNull(),
    itemsDescription: text('items_description'),
    dueDate: text('due_date'),
    daysDelayed: integer('days_delayed'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('khata_tx_customer_client_idx').on(table.customerId, table.clientTxId),
  ]
);

// B2B recurring bulk order board commitments (1:N with user)
export const bulkOrders = pgTable(
  'bulk_orders',
  {
    id: serial('id').primaryKey(),
    clientOrderId: text('client_order_id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    institutionName: text('institution_name').notNull(),
    institutionType: text('institution_type').notNull(),
    commodity: text('commodity').notNull(),
    dailyRequirementKg: doublePrecision('daily_requirement_kg').notNull(),
    weeklySchedule: text('weekly_schedule').notNull(),
    targetPricePerKg: doublePrecision('target_price_per_kg').notNull(),
    contactPerson: text('contact_person').notNull(),
    contactPhone: text('contact_phone').notNull(),
    location: text('location').notNull(),
    claimedByVendor: boolean('claimed_by_vendor').notNull().default(false),
    notes: text('notes').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('bulk_orders_user_client_idx').on(table.userUid, table.clientOrderId),
  ]
);

// ResQ zero-waste surplus clearance lots (1:N with user)
export const resqListings = pgTable(
  'resq_listings',
  {
    id: serial('id').primaryKey(),
    clientLotId: text('client_lot_id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    commodity: text('commodity').notNull(),
    vendorName: text('vendor_name').notNull(),
    vendorStall: text('vendor_stall').notNull(),
    unsoldKg: doublePrecision('unsold_kg').notNull(),
    normalPricePerKg: doublePrecision('normal_price_per_kg').notNull(),
    suggestedMarkdownPrice: doublePrecision('suggested_markdown_price').notNull(),
    discountPercent: integer('discount_percent').notNull(),
    status: text('status').notNull().default('available'),
    reservedBuyerName: text('reserved_buyer_name'),
    agreedPricePerKg: doublePrecision('agreed_price_per_kg'),
    settledAmount: doublePrecision('settled_amount'),
    paymentStatus: text('payment_status'),
    marketClosesAt: text('market_closes_at').notNull(),
    potentialSavedRupees: doublePrecision('potential_saved_rupees').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('resq_listings_user_client_idx').on(table.userUid, table.clientLotId),
  ]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  vendorProfile: one(vendorProfiles, {
    fields: [users.uid],
    references: [vendorProfiles.userUid],
  }),
  stockLogs: many(stockLogs),
  khataCustomers: many(khataCustomers),
  bulkOrders: many(bulkOrders),
  resqListings: many(resqListings),
}));

export const vendorProfilesRelations = relations(vendorProfiles, ({ one }) => ({
  user: one(users, {
    fields: [vendorProfiles.userUid],
    references: [users.uid],
  }),
}));

export const stockLogsRelations = relations(stockLogs, ({ one }) => ({
  user: one(users, {
    fields: [stockLogs.userUid],
    references: [users.uid],
  }),
}));

export const khataCustomersRelations = relations(khataCustomers, ({ one, many }) => ({
  user: one(users, {
    fields: [khataCustomers.userUid],
    references: [users.uid],
  }),
  transactions: many(khataTransactions),
}));

export const khataTransactionsRelations = relations(khataTransactions, ({ one }) => ({
  customer: one(khataCustomers, {
    fields: [khataTransactions.customerId],
    references: [khataCustomers.id],
  }),
  user: one(users, {
    fields: [khataTransactions.userUid],
    references: [users.uid],
  }),
}));

export const bulkOrdersRelations = relations(bulkOrders, ({ one }) => ({
  user: one(users, {
    fields: [bulkOrders.userUid],
    references: [users.uid],
  }),
}));

export const resqListingsRelations = relations(resqListings, ({ one }) => ({
  user: one(users, {
    fields: [resqListings.userUid],
    references: [users.uid],
  }),
}));
