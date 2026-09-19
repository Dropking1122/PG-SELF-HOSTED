import { pgTable, serial, text, timestamp, numeric, integer, boolean, index } from "drizzle-orm/pg-core";

export const pgTransactionsTable = pgTable(
  "pg_transactions",
  {
    id: serial("id").primaryKey(),
    orderId: text("order_id").notNull().unique(),
    clientId: text("client_id").notNull().default("revdwabot"),
    provider: text("provider").notNull(), // 'shopeepay' | 'gopay' | 'qris'
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    fee: numeric("fee", { precision: 12, scale: 2 }).notNull().default("0"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
    status: text("status").notNull().default("pending"), // 'pending' | 'paid' | 'expired' | 'failed' | 'cancelled'
    qrisString: text("qris_string"),
    qrUrl: text("qr_url"),
    customerName: text("customer_name"),
    customerPhone: text("customer_phone"),
    callbackUrl: text("callback_url"),
    providerTxId: text("provider_tx_id"),
    issuer: text("issuer"),
    metadata: text("metadata"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_pg_tx_order_id").on(table.orderId),
    index("idx_pg_tx_provider").on(table.provider),
    index("idx_pg_tx_status").on(table.status),
    index("idx_pg_tx_created_at").on(table.createdAt),
    index("idx_pg_tx_status_created_at").on(table.status, table.createdAt),
    index("idx_pg_tx_provider_tx_id").on(table.providerTxId),
    index("idx_pg_tx_client_id").on(table.clientId),
  ]
);

export const pgWebhookEventsTable = pgTable(
  "pg_webhook_events",
  {
    id: serial("id").primaryKey(),
    provider: text("provider").notNull(),
    eventType: text("event_type").notNull().default("payment_notification"),
    transactionId: integer("transaction_id"),
    orderId: text("order_id"),
    rawPayload: text("raw_payload").notNull(),
    headers: text("headers"),
    status: text("status").notNull().default("success"), // 'success' | 'failed' | 'ignored'
    errorMessage: text("error_message"),
    ipAddress: text("ip_address"),
    clientNotified: boolean("client_notified").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_pg_wh_provider").on(table.provider),
    index("idx_pg_wh_order_id").on(table.orderId),
    index("idx_pg_wh_status").on(table.status),
    index("idx_pg_wh_created_at").on(table.createdAt),
  ]
);

export const pgProviderConfigsTable = pgTable("pg_provider_configs", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const pgApiClientsTable = pgTable("pg_api_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  apiKey: text("api_key").notNull().unique(),
  webhookUrl: text("webhook_url"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pgSystemLogsTable = pgTable(
  "pg_system_logs",
  {
    id: serial("id").primaryKey(),
    level: text("level").notNull().default("INFO"), // 'ERROR' | 'WARN' | 'INFO'
    source: text("source").notNull().default("system"), // 'shopeepay' | 'gopay' | 'api' | 'webhook' | 'auth'
    message: text("message").notNull(),
    details: text("details"),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_pg_log_level").on(table.level),
    index("idx_pg_log_source").on(table.source),
    index("idx_pg_log_created_at").on(table.createdAt),
  ]
);

export type PgTransaction = typeof pgTransactionsTable.$inferSelect;
export type InsertPgTransaction = typeof pgTransactionsTable.$inferInsert;

export type PgWebhookEvent = typeof pgWebhookEventsTable.$inferSelect;
export type InsertPgWebhookEvent = typeof pgWebhookEventsTable.$inferInsert;

export type PgProviderConfig = typeof pgProviderConfigsTable.$inferSelect;
export type PgApiClient = typeof pgApiClientsTable.$inferSelect;

export type PgSystemLog = typeof pgSystemLogsTable.$inferSelect;
export type InsertPgSystemLog = typeof pgSystemLogsTable.$inferInsert;
