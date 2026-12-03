import {
  bigint,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { products } from '@/lib/db/schema/intake-icp';
import { leads, people } from '@/lib/db/schema/discovery';

export const templates = pgTable('templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  name: text('name').notNull(),
  channel: text('channel').notNull(),
  persona: text('persona'),
  tone: text('tone'),
  maxWords: integer('max_words').notNull(),
  cta: text('cta'),
  bodySkeleton: text('body_skeleton'),
});

export const valueProps = pgTable('value_props', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id),
  label: text('label').notNull(),
  text: text('text').notNull(),
});

export const sequences = pgTable('sequences', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  leadId: uuid('lead_id')
    .notNull()
    .references(() => leads.id),
  personId: uuid('person_id').references(() => people.id),
  status: text('status').notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const outreachMessages = pgTable('outreach_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  sequenceId: uuid('sequence_id')
    .notNull()
    .references(() => sequences.id),
  leadId: uuid('lead_id')
    .notNull()
    .references(() => leads.id),
  step: integer('step').notNull(),
  channel: text('channel').notNull(),
  sendAfterDays: integer('send_after_days').notNull().default(0),
  templateId: uuid('template_id').references(() => templates.id),
  valuePropId: uuid('value_prop_id').references(() => valueProps.id),
  variantId: text('variant_id').notNull(),
  subject: text('subject'),
  body: text('body').notNull(),
  signalIds: uuid('signal_ids').array().notNull().default([]),
  riskFlags: jsonb('risk_flags').notNull().default([]),
  status: text('status').notNull().default('needs_review'),
  bodyHash: text('body_hash'),
  approvedHash: text('approved_hash'),
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  rejectedReason: text('rejected_reason'),
  provider: text('provider'),
  providerMessageId: text('provider_message_id'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const approvals = pgTable('approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  messageId: uuid('message_id')
    .notNull()
    .references(() => outreachMessages.id),
  decision: text('decision').notNull(),
  editorUserId: uuid('editor_user_id').notNull(),
  beforeBody: text('before_body'),
  afterBody: text('after_body'),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const emailEvents = pgTable('email_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  messageId: uuid('message_id').references(() => outreachMessages.id),
  provider: text('provider').notNull(),
  eventType: text('event_type').notNull(),
  raw: jsonb('raw'),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow(),
});

export const suppressionList = pgTable(
  'suppression_list',
  {
    orgId: uuid('org_id').notNull(),
    email: text('email').notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.email] })],
);

export const pipelineEvents = pgTable('pipeline_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  leadId: uuid('lead_id')
    .notNull()
    .references(() => leads.id),
  fromStage: text('from_stage'),
  toStage: text('to_stage').notNull(),
  actorType: text('actor_type').notNull(),
  actorId: text('actor_id'),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orgId: uuid('org_id').notNull(),
  ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
  actorType: text('actor_type').notNull(),
  actorId: text('actor_id'),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id'),
  leadId: uuid('lead_id'),
  details: jsonb('details').notNull().default({}),
});
