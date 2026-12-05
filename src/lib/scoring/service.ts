import { and, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { companies, leads, people, signals } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { isNeo4jConfigured } from '@/lib/graph/neo4j';
import { upsertCompanyNode } from '@/lib/graph/writers';
import { logger } from '@/lib/logger';
import { err, ok, type Result } from '@/lib/result';
import {
  computeCompositeScore,
  computeFitScore,
  computeIntentScore,
  type ComputedLeadScore,
} from './engine';

export async function scoreAndPersistLead(
  orgId: string,
  leadId: string,
  now = new Date(),
): Promise<Result<ComputedLeadScore, AppError>> {
  const db = getDb();
  const [lead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, leadId), eq(leads.orgId, orgId)))
    .limit(1);

  if (!lead) {
    return err(new AppError('NOT_FOUND', 'Lead not found'));
  }

  const [company] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.id, lead.companyId), eq(companies.orgId, orgId)))
    .limit(1);

  if (!company) {
    return err(new AppError('NOT_FOUND', 'Company not found'));
  }

  const [primaryPerson] = await db
    .select({ id: people.id })
    .from(people)
    .where(and(eq(people.companyId, company.id), eq(people.orgId, orgId)))
    .limit(1);

  const compSignals = await db
    .select({
      id: signals.id,
      type: signals.type,
      title: signals.title,
      detectedAt: signals.detectedAt,
    })
    .from(signals)
    .where(
      and(eq(signals.orgId, orgId), eq(signals.companyId, company.id), eq(signals.isDemo, false)),
    );

  const fit = computeFitScore({
    industryMatch: Boolean(company.industry || company.naics),
    sizeMatch: company.employeeCount !== null,
    personaScore: primaryPerson ? 1 : 0,
    geographyMatch: Boolean(company.hqCountry),
    techStackMatch: compSignals.some((s) => s.type === 'tech_change'),
    referenceSimilarityScore: 0,
  });

  const intent = computeIntentScore(compSignals, now);
  const { compositeScore, tier } = computeCompositeScore(fit.score, intent.score);

  const breakdown: ComputedLeadScore = {
    fit,
    intent,
    compositeScore,
    tier,
  };

  await db
    .update(leads)
    .set({
      fitScore: fit.score,
      intentScore: intent.score,
      compositeScore,
      tier,
      scoreBreakdown: breakdown,
    })
    .where(eq(leads.id, lead.id));

  if (isNeo4jConfigured()) {
    try {
      await upsertCompanyNode({
        id: company.id,
        orgId,
        name: company.name,
        domain: company.domain,
        industry: company.industry,
        naics: company.naics,
        employeeCount: company.employeeCount,
        hqCountry: company.hqCountry,
        tier,
        isDemo: company.isDemo,
      });
    } catch (error) {
      logger.warn({ orgId, err: String(error) }, 'best-effort Neo4j score sync failed');
    }
  }

  return ok(breakdown);
}

export async function reScoreLeadsForCompany(
  orgId: string,
  companyId: string,
  now = new Date(),
): Promise<Result<{ rescoredCount: number }, AppError>> {
  const db = getDb();
  const rows = await db
    .select({ id: leads.id })
    .from(leads)
    .where(and(eq(leads.orgId, orgId), eq(leads.companyId, companyId), eq(leads.isDemo, false)));

  let rescoredCount = 0;
  for (const row of rows) {
    const res = await scoreAndPersistLead(orgId, row.id, now);
    if (res.ok) rescoredCount += 1;
  }

  return ok({ rescoredCount });
}
