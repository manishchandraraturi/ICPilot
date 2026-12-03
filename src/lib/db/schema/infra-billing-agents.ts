import {
  bigint,
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const jobs = pgTable('jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  type: text('type').notNull(),
  status: text('status').notNull().default('queued'),
  params: jsonb('params').notNull().default({}),
  cursor: jsonb('cursor').notNull().default({}),
  progress: integer('progress').notNull().default(0),
  total: integer('total'),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const agentEvents = pgTable('agent_events', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orgId: uuid('org_id').notNull(),
  runId: uuid('run_id'),
  ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
  type: text('type').notNull(),
  message: text('message').notNull(),
  data: jsonb('data').notNull().default({}),
});

export const providerQuota = pgTable(
  'provider_quota',
  {
    orgId: uuid('org_id').notNull(),
    provider: text('provider').notNull(),
    period: text('period').notNull(),
    used: integer('used').notNull().default(0),
    limit_: integer('limit_').notNull(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.provider, table.period] })],
);

export const apiCache = pgTable('api_cache', {
  key: text('key').primaryKey(),
  orgId: uuid('org_id'),
  value: jsonb('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const usageEvents = pgTable('usage_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  eventName: text('event_name').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull(),
  leadId: uuid('lead_id'),
  properties: jsonb('properties').notNull().default({}),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  synced: boolean('synced').notNull().default(false),
  syncError: text('sync_error'),
});

export const creditWallet = pgTable('credit_wallet', {
  orgId: uuid('org_id').primaryKey(),
  balance: numeric('balance', { precision: 12, scale: 2 }).notNull().default('0'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const costLedger = pgTable('cost_ledger', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  leadId: uuid('lead_id'),
  kind: text('kind').notNull(),
  credits: numeric('credits', { precision: 12, scale: 2 }).notNull(),
  usdEquiv: numeric('usd_equiv', { precision: 12, scale: 4 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const agentRuns = pgTable('agent_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  goal: text('goal').notNull(),
  status: text('status').notNull().default('running'),
  tokensIn: bigint('tokens_in', { mode: 'number' }).default(0),
  tokensOut: bigint('tokens_out', { mode: 'number' }).default(0),
  costUsd: numeric('cost_usd', { precision: 12, scale: 4 }).default('0'),
  bandSessionId: text('band_session_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const agentMessages = pgTable('agent_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  runId: uuid('run_id')
    .notNull()
    .references(() => agentRuns.id),
  fromRole: text('from_role').notNull(),
  toRole: text('to_role'),
  text: text('text').notNull(),
  tokensIn: integer('tokens_in').default(0),
  tokensOut: integer('tokens_out').default(0),
  costUsd: numeric('cost_usd', { precision: 12, scale: 6 }).default('0'),
  ts: timestamp('ts', { withTimezone: true }).defaultNow(),
});

export const agentApprovals = pgTable('agent_approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  runId: uuid('run_id')
    .notNull()
    .references(() => agentRuns.id),
  kind: text('kind').notNull(),
  payload: jsonb('payload').notNull(),
  status: text('status').notNull().default('pending'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});

export const savedViews = pgTable('saved_views', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  route: text('route').notNull(),
  filters: jsonb('filters').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});
