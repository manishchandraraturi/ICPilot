import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { vector768 } from '@/lib/db/schema/custom-types';
import { organizations } from '@/lib/db/schema/tenancy';

export const products = pgTable('products', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organizations.id),
  name: text('name').notNull(),
  oneLiner: text('one_liner'),
  domain: text('domain'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const intake = pgTable('intake', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organizations.id),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id),
  data: jsonb('data').notNull().default({}),
  missingFields: text('missing_fields').array().notNull().default([]),
  completeness: numeric('completeness', { precision: 3, scale: 2 }).notNull().default('0'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const intakeMessages = pgTable('intake_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  intakeId: uuid('intake_id')
    .notNull()
    .references(() => intake.id),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const icpVersions = pgTable(
  'icp_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    version: integer('version').notNull(),
    status: text('status').notNull().default('draft'),
    fields: jsonb('fields').notNull(),
    approvedBy: uuid('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [unique().on(table.productId, table.version)],
);

export const expansionSegments = pgTable('expansion_segments', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  icpVersionId: uuid('icp_version_id')
    .notNull()
    .references(() => icpVersions.id),
  segment: text('segment').notNull(),
  kind: text('kind').notNull(),
  reasoning: text('reasoning').notNull(),
  evidenceSourceIds: uuid('evidence_source_ids').array().notNull().default([]),
  confidence: numeric('confidence', { precision: 3, scale: 2 }).notNull(),
  status: text('status').notNull().default('suggested'),
  adjustedValue: jsonb('adjusted_value'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});

export const sources = pgTable(
  'sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').notNull(),
    url: text('url').notNull(),
    title: text('title'),
    sourceType: text('source_type').notNull(),
    text: text('text').notNull(),
    contentHash: text('content_hash').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
    isDemo: boolean('is_demo').notNull().default(false),
  },
  (table) => [unique().on(table.orgId, table.url, table.contentHash)],
);

export const sourceChunks = pgTable('source_chunks', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  sourceId: uuid('source_id')
    .notNull()
    .references(() => sources.id, { onDelete: 'cascade' }),
  chunkIndex: integer('chunk_index').notNull(),
  text: text('text').notNull(),
  embedding: vector768('embedding'),
});
