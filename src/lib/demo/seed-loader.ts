import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb } from '@/lib/db/client';
import {
  companies,
  competitorClaims,
  competitorPricing,
  competitors,
  enrichmentResults,
  icpVersions,
  intake,
  leadCitations,
  leads,
  organizations,
  people,
  products,
  signals,
  sources,
} from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

function isExampleDomain(domain: string): boolean {
  const normalized = domain.trim().toLowerCase();
  return normalized === 'example' || normalized.endsWith('.example');
}

function isExampleUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return isExampleDomain(parsed.hostname);
  } catch {
    return false;
  }
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

const exampleDomainSchema = z
  .string()
  .min(3)
  .refine(isExampleDomain, 'Demo domain must end with .example');

const exampleUrlSchema = z
  .string()
  .url()
  .refine(isExampleUrl, 'Demo URL must use a .example domain');

const quoteSchema = z.string().min(8).max(400);

export const demoWorkspaceSchema = z.object({
  organization: z.object({
    id: z.string().uuid(),
    name: z.string().min(1),
    dispatch_mode: z.enum(['dry_run', 'sandbox', 'live']),
  }),
  product: z.object({
    id: z.string().uuid(),
    name: z.string().min(1),
    one_liner: z.string(),
    domain: exampleDomainSchema,
  }),
  intake: z.object({
    id: z.string().uuid(),
    completeness: z.string(),
    missing_fields: z.array(z.string()),
    data: z.record(z.string(), z.unknown()),
  }),
  icp_version: z.object({
    id: z.string().uuid(),
    version: z.number().int().positive(),
    status: z.enum(['draft', 'approved', 'archived']),
    fields: z.record(z.string(), z.unknown()),
  }),
});

export const demoSourceSchema = z.object({
  id: z.string().uuid(),
  url: exampleUrlSchema,
  title: z.string().min(1),
  source_type: z.enum(['website', 'filing', 'press', 'job_posting', 'other']),
  content_hash: z.string().min(1),
  text: z.string().min(20),
});

export const demoLeadEntrySchema = z.object({
  company: z.object({
    id: z.string().uuid(),
    name: z.string().min(1),
    domain: exampleDomainSchema,
    industry: z.string(),
    naics: z.string(),
    employee_count: z.number().int().positive(),
    revenue_band: z.string(),
    hq_location: z.string(),
    hq_country: z.string(),
    description: z.string(),
  }),
  person: z.object({
    id: z.string().uuid(),
    full_name: z.string().min(1),
    title: z.string(),
    seniority: z.string(),
    linkedin_url: exampleUrlSchema,
  }),
  lead: z.object({
    id: z.string().uuid(),
    stage: z.enum(['matched', 'contacted', 'replied', 'meeting_booked', 'closed_won', 'closed_lost']),
    fit_score: z.number().int().min(0).max(100),
    intent_score: z.number().int().min(0).max(100),
    composite_score: z.number().int().min(0).max(100),
    tier: z.enum(['A', 'B', 'C']),
  }),
  citation: z.object({
    source_id: z.string().uuid(),
    url: exampleUrlSchema,
    quote: quoteSchema,
  }),
  signal: z.object({
    type: z.enum([
      'funding',
      'job_posting',
      'exec_hire',
      'tech_change',
      'churn_risk',
      'renewal_window',
      'competitor_negative',
      'pricing_change',
      'press_mention',
      'hiring_freeze',
    ]),
    title: z.string().min(1),
    strength: z.string(),
    source_id: z.string().uuid(),
    quote: quoteSchema,
  }),
  enrichment: z.object({
    provider: z.enum(['hunter', 'apollo', 'clearbit', 'prospeo', 'own_dns']),
    field: z.enum(['email', 'linkedin_url', 'domain', 'hq_location']),
    value: z.string().nullable(),
    status: z.enum(['verified', 'unverified', 'risky', 'not_found', 'not_configured', 'error']),
    confidence: z.string().nullable(),
    mx_valid: z.boolean().nullable(),
  }),
});

export const demoCompetitorSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  domain: exampleDomainSchema,
  category: z.enum(['direct', 'indirect', 'alternative']),
  positioning: z.string(),
  claim: z.object({
    claim: z.string().min(1),
    source_id: z.string().uuid(),
    quote: quoteSchema,
    verified: z.literal(true),
  }),
  pricing: z.object({
    tier_name: z.string().nullable(),
    price_text: z.string().nullable(),
    packaging: z.string().nullable(),
    is_public: z.boolean(),
    source_id: z.string().uuid().nullable(),
  }),
});

export interface ValidatedDemoSeed {
  workspace: z.infer<typeof demoWorkspaceSchema>;
  sources: Array<z.infer<typeof demoSourceSchema>>;
  leads: Array<z.infer<typeof demoLeadEntrySchema>>;
  competitors: Array<z.infer<typeof demoCompetitorSchema>>;
}

function assertQuoteInSource(
  sourceMap: Map<string, string>,
  sourceId: string,
  quote: string,
  label: string,
): void {
  const sourceText = sourceMap.get(sourceId);
  if (!sourceText) {
    throw new AppError('VALIDATION', `${label} references missing source_id ${sourceId}`);
  }
  if (!normalizeText(sourceText).includes(normalizeText(quote))) {
    throw new AppError('VALIDATION', `${label} quote does not appear verbatim in source ${sourceId}`);
  }
}

/** Validates raw demo seed objects for schema, .example domains, and verbatim source quotes. */
export function validateDemoSeedData(raw: {
  workspace: unknown;
  sources: unknown;
  leads: unknown;
  competitors: unknown;
}): ValidatedDemoSeed {
  const workspace = demoWorkspaceSchema.parse(raw.workspace);
  const parsedSources = z.array(demoSourceSchema).min(1).parse(raw.sources);
  const parsedLeads = z.array(demoLeadEntrySchema).min(1).parse(raw.leads);
  const parsedCompetitors = z.array(demoCompetitorSchema).min(1).parse(raw.competitors);

  const sourceMap = new Map(parsedSources.map((s) => [s.id, s.text]));

  for (const entry of parsedLeads) {
    assertQuoteInSource(sourceMap, entry.citation.source_id, entry.citation.quote, entry.company.name);
    assertQuoteInSource(sourceMap, entry.signal.source_id, entry.signal.quote, `${entry.company.name} signal`);
  }
  for (const comp of parsedCompetitors) {
    assertQuoteInSource(sourceMap, comp.claim.source_id, comp.claim.quote, comp.name);
  }

  return { workspace, sources: parsedSources, leads: parsedLeads, competitors: parsedCompetitors };
}

/** Loads and validates all demo seed JSON files from db/seed/demo/. */
export function loadAndValidateDemoSeed(
  seedDir = resolve(process.cwd(), 'db', 'seed', 'demo'),
): ValidatedDemoSeed {
  const readJson = (file: string): unknown =>
    JSON.parse(readFileSync(resolve(seedDir, file), 'utf8'));

  return validateDemoSeedData({
    workspace: readJson('workspace.json'),
    sources: readJson('sources.json'),
    leads: readJson('leads.json'),
    competitors: readJson('competitors.json'),
  });
}

/** Filters out isDemo rows unless includeSampleData is explicitly true (schema.md §4 rule 5). */
export function filterAnalyticsLeads<T extends { isDemo: boolean }>(
  rows: readonly T[],
  includeSampleData: boolean,
): T[] {
  return includeSampleData ? [...rows] : rows.filter((row) => !row.isDemo);
}

/** Idempotently seeds the demo dataset into Postgres with is_demo = true on all business rows. */
export async function seedDemoDataset(
  db: AppDb,
  seedDir?: string,
): Promise<Result<{ orgId: string; productId: string; leadsCount: number; sourcesCount: number }>> {
  try {
    const seed = loadAndValidateDemoSeed(seedDir);
    const orgId = seed.workspace.organization.id;

    await db.transaction(async (tx) => {
      await tx.delete(enrichmentResults).where(eq(enrichmentResults.orgId, orgId));
      await tx.delete(signals).where(eq(signals.orgId, orgId));
      await tx.delete(competitorClaims).where(eq(competitorClaims.orgId, orgId));
      await tx.delete(competitorPricing).where(eq(competitorPricing.orgId, orgId));
      await tx.delete(competitors).where(eq(competitors.orgId, orgId));
      await tx.delete(leads).where(eq(leads.orgId, orgId));
      await tx.delete(people).where(eq(people.orgId, orgId));
      await tx.delete(companies).where(eq(companies.orgId, orgId));
      await tx.delete(sources).where(eq(sources.orgId, orgId));
      await tx.delete(icpVersions).where(eq(icpVersions.orgId, orgId));
      await tx.delete(intake).where(eq(intake.orgId, orgId));
      await tx.delete(products).where(eq(products.orgId, orgId));

      await tx
        .insert(organizations)
        .values({
          id: orgId,
          name: seed.workspace.organization.name,
          dispatchMode: seed.workspace.organization.dispatch_mode,
        })
        .onConflictDoNothing();

      await tx.insert(products).values({
        id: seed.workspace.product.id,
        orgId,
        name: seed.workspace.product.name,
        oneLiner: seed.workspace.product.one_liner,
        domain: seed.workspace.product.domain,
        isDemo: true,
      });

      await tx.insert(intake).values({
        id: seed.workspace.intake.id,
        orgId,
        productId: seed.workspace.product.id,
        data: seed.workspace.intake.data,
        missingFields: seed.workspace.intake.missing_fields,
        completeness: seed.workspace.intake.completeness,
      });

      await tx.insert(icpVersions).values({
        id: seed.workspace.icp_version.id,
        orgId,
        productId: seed.workspace.product.id,
        version: seed.workspace.icp_version.version,
        status: seed.workspace.icp_version.status,
        fields: seed.workspace.icp_version.fields,
      });

      for (const src of seed.sources) {
        await tx.insert(sources).values({
          id: src.id,
          orgId,
          url: src.url,
          title: src.title,
          sourceType: src.source_type,
          text: src.text,
          contentHash: src.content_hash,
          isDemo: true,
        });
      }

      for (const entry of seed.leads) {
        await tx.insert(companies).values({
          ...entry.company,
          orgId,
          employeeCount: entry.company.employee_count,
          revenueBand: entry.company.revenue_band,
          hqLocation: entry.company.hq_location,
          hqCountry: entry.company.hq_country,
          isDemo: true,
        });

        await tx.insert(people).values({
          id: entry.person.id,
          orgId,
          companyId: entry.company.id,
          fullName: entry.person.full_name,
          title: entry.person.title,
          seniority: entry.person.seniority,
          linkedinUrl: entry.person.linkedin_url,
          isDemo: true,
        });

        await tx.insert(leads).values({
          id: entry.lead.id,
          orgId,
          productId: seed.workspace.product.id,
          icpVersionId: seed.workspace.icp_version.id,
          companyId: entry.company.id,
          primaryPersonId: entry.person.id,
          stage: entry.lead.stage,
          fitScore: entry.lead.fit_score,
          intentScore: entry.lead.intent_score,
          compositeScore: entry.lead.composite_score,
          tier: entry.lead.tier,
          isDemo: true,
        });

        await tx.insert(leadCitations).values({
          orgId,
          leadId: entry.lead.id,
          subject: 'company',
          sourceId: entry.citation.source_id,
          url: entry.citation.url,
          quote: entry.citation.quote,
          verified: true,
          verificationMethod: 'exact_seed',
        });

        await tx.insert(signals).values({
          orgId,
          companyId: entry.company.id,
          type: entry.signal.type,
          title: entry.signal.title,
          strength: entry.signal.strength,
          sourceId: entry.signal.source_id,
          quote: entry.signal.quote,
          isDemo: true,
        });

        await tx.insert(enrichmentResults).values({
          orgId,
          leadId: entry.lead.id,
          personId: entry.person.id,
          companyId: entry.company.id,
          provider: entry.enrichment.provider,
          field: entry.enrichment.field,
          value: entry.enrichment.value,
          status: entry.enrichment.status,
          confidence: entry.enrichment.confidence,
          mxValid: entry.enrichment.mx_valid,
        });
      }

      for (const comp of seed.competitors) {
        await tx.insert(competitors).values({
          id: comp.id,
          orgId,
          productId: seed.workspace.product.id,
          name: comp.name,
          domain: comp.domain,
          category: comp.category,
          positioning: comp.positioning,
          isDemo: true,
        });

        await tx.insert(competitorClaims).values({
          orgId,
          competitorId: comp.id,
          claim: comp.claim.claim,
          sourceId: comp.claim.source_id,
          quote: comp.claim.quote,
          verified: comp.claim.verified,
        });

        await tx.insert(competitorPricing).values({
          orgId,
          competitorId: comp.id,
          tierName: comp.pricing.tier_name,
          priceText: comp.pricing.price_text,
          packaging: comp.pricing.packaging,
          isPublic: comp.pricing.is_public,
          sourceId: comp.pricing.source_id,
        });
      }
    });

    return ok({
      orgId,
      productId: seed.workspace.product.id,
      leadsCount: seed.leads.length,
      sourcesCount: seed.sources.length,
    });
  } catch (caught) {
    if (caught instanceof AppError) {
      return err(caught);
    }
    return err(new AppError('INTERNAL', 'Failed to seed demo dataset', { cause: caught }));
  }
}
