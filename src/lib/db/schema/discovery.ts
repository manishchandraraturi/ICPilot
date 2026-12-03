import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { vector768 } from '@/lib/db/schema/custom-types';
import { icpVersions, products, sources } from '@/lib/db/schema/intake-icp';

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').notNull(),
    name: text('name').notNull(),
    domain: text('domain'),
    industry: text('industry'),
    naics: text('naics'),
    employeeCount: integer('employee_count'),
    revenueBand: text('revenue_band'),
    hqLocation: text('hq_location'),
    hqCountry: text('hq_country'),
    description: text('description'),
    embedding: vector768('embedding'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [unique().on(table.orgId, table.domain)],
);

export const people = pgTable('people', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  companyId: uuid('company_id').references(() => companies.id),
  fullName: text('full_name').notNull(),
  title: text('title'),
  seniority: text('seniority'),
  linkedinUrl: text('linkedin_url'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const personHistory = pgTable('person_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  personId: uuid('person_id')
    .notNull()
    .references(() => people.id),
  kind: text('kind').notNull(),
  orgName: text('org_name').notNull(),
  role: text('role'),
  startYear: integer('start_year'),
  endYear: integer('end_year'),
  sourceId: uuid('source_id').references(() => sources.id),
});

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    icpVersionId: uuid('icp_version_id')
      .notNull()
      .references(() => icpVersions.id),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id),
    primaryPersonId: uuid('primary_person_id').references(() => people.id),
    stage: text('stage').notNull().default('matched'),
    fitScore: smallint('fit_score'),
    intentScore: smallint('intent_score'),
    compositeScore: smallint('composite_score'),
    tier: text('tier'),
    scoreBreakdown: jsonb('score_breakdown'),
    excluded: boolean('excluded').notNull().default(false),
    exclusionReason: text('exclusion_reason'),
    exclusionSourceId: uuid('exclusion_source_id').references(() => sources.id),
    likelyEvaluating: boolean('likely_evaluating').notNull().default(false),
    evaluatingReason: text('evaluating_reason'),
    ownerType: text('owner_type').notNull().default('ai'),
    ownerUserId: uuid('owner_user_id'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [unique().on(table.productId, table.companyId)],
);

export const leadCitations = pgTable('lead_citations', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  leadId: uuid('lead_id')
    .notNull()
    .references(() => leads.id, { onDelete: 'cascade' }),
  subject: text('subject').notNull(),
  sourceId: uuid('source_id')
    .notNull()
    .references(() => sources.id),
  url: text('url').notNull(),
  quote: text('quote').notNull(),
  verified: boolean('verified').notNull(),
  verificationMethod: text('verification_method'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow(),
});

export const signals = pgTable('signals', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  companyId: uuid('company_id')
    .notNull()
    .references(() => companies.id),
  type: text('type').notNull(),
  title: text('title').notNull(),
  detail: text('detail'),
  strength: numeric('strength', { precision: 3, scale: 2 }).default('0.5'),
  sourceId: uuid('source_id')
    .notNull()
    .references(() => sources.id),
  quote: text('quote'),
  detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
  isDemo: boolean('is_demo').notNull().default(false),
});

export const competitors = pgTable('competitors', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id),
  name: text('name').notNull(),
  domain: text('domain'),
  category: text('category').notNull(),
  positioning: text('positioning'),
  valueProps: jsonb('value_props').notNull().default([]),
  advantagesVsUs: jsonb('advantages_vs_us').default([]),
  differentiatorsOurs: jsonb('differentiators_ours').default([]),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const competitorClaims = pgTable('competitor_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  competitorId: uuid('competitor_id')
    .notNull()
    .references(() => competitors.id, { onDelete: 'cascade' }),
  claim: text('claim').notNull(),
  sourceId: uuid('source_id')
    .notNull()
    .references(() => sources.id),
  quote: text('quote').notNull(),
  verified: boolean('verified').notNull(),
});

export const competitorPricing = pgTable('competitor_pricing', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  competitorId: uuid('competitor_id')
    .notNull()
    .references(() => competitors.id, { onDelete: 'cascade' }),
  tierName: text('tier_name'),
  priceText: text('price_text'),
  packaging: text('packaging'),
  isPublic: boolean('is_public').notNull().default(true),
  sourceId: uuid('source_id').references(() => sources.id),
});

export const companyUsesCompetitor = pgTable(
  'company_uses_competitor',
  {
    orgId: uuid('org_id').notNull(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id),
    competitorId: uuid('competitor_id')
      .notNull()
      .references(() => competitors.id),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
    quote: text('quote'),
  },
  (table) => [primaryKey({ columns: [table.companyId, table.competitorId] })],
);

export const enrichmentResults = pgTable('enrichment_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  leadId: uuid('lead_id').references(() => leads.id),
  personId: uuid('person_id').references(() => people.id),
  companyId: uuid('company_id').references(() => companies.id),
  provider: text('provider').notNull(),
  field: text('field').notNull(),
  value: text('value'),
  status: text('status').notNull(),
  confidence: numeric('confidence', { precision: 3, scale: 2 }),
  mxValid: boolean('mx_valid'),
  deliverability: text('deliverability'),
  rawRef: text('raw_ref'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});
