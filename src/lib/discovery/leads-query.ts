import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import {
  auditLog,
  companies,
  icpVersions,
  leadCitations,
  leads,
  people,
  pipelineEvents,
  signals,
} from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { createJob, runJobStep } from '@/lib/jobs';
import { err, ok, type Result } from '@/lib/result';
import { DISCOVERY_JOB_TYPE } from './job-handler';
import { DEFAULT_DISCOVERY_BUDGET, type DiscoveryBudget } from './schema';

export type LeadStage =
  | 'matched'
  | 'enriched'
  | 'drafted'
  | 'approved'
  | 'sent'
  | 'replied'
  | 'qualified'
  | 'lost';

export interface LeadCitationSummary {
  id: string;
  subject: string;
  sourceId: string | null;
  url: string;
  quote: string;
  verified: boolean;
  verificationMethod: string | null;
  verifiedAt: string | null;
}

export interface LeadListItem {
  id: string;
  companyId: string;
  companyName: string;
  companyDomain: string | null;
  industry: string | null;
  hqCountry: string | null;
  stage: string;
  tier: string | null;
  fitScore: number | null;
  intentScore: number | null;
  compositeScore: number | null;
  excluded: boolean;
  exclusionReason: string | null;
  isDemo: boolean;
  createdAt: string;
  person: {
    id: string;
    fullName: string;
    title: string | null;
    seniority: string | null;
  } | null;
  citations: LeadCitationSummary[];
  signalCount: number;
}

export interface LeadDetailRecord extends LeadListItem {
  icpVersionId: string | null;
  ownerType: string;
  companyDescription: string | null;
  employeeCount: number | null;
  hqLocation: string | null;
  signals: Array<{
    id: string;
    type: string;
    title: string;
    detail: string | null;
    quote: string | null;
    createdAt: string;
  }>;
  pipelineEvents: Array<{
    id: string;
    fromStage: string | null;
    toStage: string;
    actorType: string;
    reason: string | null;
    createdAt: string;
  }>;
  auditEntries: Array<{
    id: string;
    actorType: string;
    action: string;
    details: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export async function startDiscoveryRun(args: {
  orgId: string;
  icpVersionId: string;
  budget?: DiscoveryBudget;
}): Promise<Result<{ jobId: string; done: boolean; progress: number; total: number | null }, AppError>> {
  const db = getDb();
  const [icp] = await db
    .select({ id: icpVersions.id, status: icpVersions.status })
    .from(icpVersions)
    .where(and(eq(icpVersions.id, args.icpVersionId), eq(icpVersions.orgId, args.orgId)))
    .limit(1);

  if (!icp) {
    return err(new AppError('NOT_FOUND', 'ICP version not found'));
  }
  if (icp.status !== 'approved') {
    return err(new AppError('VALIDATION', 'Only an approved ICP version can run discovery'));
  }

  const jobRes = await createJob({
    orgId: args.orgId,
    type: DISCOVERY_JOB_TYPE,
    params: {
      icpVersionId: args.icpVersionId,
      budget: args.budget ?? DEFAULT_DISCOVERY_BUDGET,
    },
  });
  if (!jobRes.ok) return err(jobRes.error);

  const stepRes = await runJobStep({ orgId: args.orgId, jobId: jobRes.value.id });
  if (!stepRes.ok) return err(stepRes.error);

  return ok({
    jobId: jobRes.value.id,
    done: stepRes.value.done,
    progress: stepRes.value.progress,
    total: stepRes.value.job.total,
  });
}

export async function listLeadsForOrg(args: {
  orgId: string;
  includeExcluded?: boolean;
  includeDemo?: boolean;
  tier?: 'A' | 'B' | 'C';
  stage?: string;
  search?: string;
}): Promise<Result<LeadListItem[], AppError>> {
  const db = getDb();
  const conditions = [eq(leads.orgId, args.orgId)];
  if (!args.includeDemo) conditions.push(eq(leads.isDemo, false));
  if (!args.includeExcluded) conditions.push(eq(leads.excluded, false));
  if (args.tier) conditions.push(eq(leads.tier, args.tier));
  if (args.stage) conditions.push(eq(leads.stage, args.stage));

  const rows = await db
    .select({
      id: leads.id,
      companyId: companies.id,
      companyName: companies.name,
      companyDomain: companies.domain,
      industry: companies.industry,
      hqCountry: companies.hqCountry,
      stage: leads.stage,
      tier: leads.tier,
      fitScore: leads.fitScore,
      intentScore: leads.intentScore,
      compositeScore: leads.compositeScore,
      excluded: leads.excluded,
      exclusionReason: leads.exclusionReason,
      isDemo: leads.isDemo,
      createdAt: leads.createdAt,
      personId: people.id,
      personFullName: people.fullName,
      personTitle: people.title,
      personSeniority: people.seniority,
    })
    .from(leads)
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .leftJoin(people, eq(leads.primaryPersonId, people.id))
    .where(and(...conditions))
    .orderBy(desc(leads.createdAt))
    .limit(100);

  const searchTerm = args.search?.trim().toLowerCase();
  const filtered = searchTerm
    ? rows.filter(
        (r) =>
          r.companyName.toLowerCase().includes(searchTerm) ||
          (r.companyDomain ?? '').toLowerCase().includes(searchTerm) ||
          (r.personFullName ?? '').toLowerCase().includes(searchTerm) ||
          (r.personTitle ?? '').toLowerCase().includes(searchTerm),
      )
    : rows;

  if (filtered.length === 0) return ok([]);

  const leadIds = filtered.map((r) => r.id);
  const companyIds = Array.from(new Set(filtered.map((r) => r.companyId)));

  const [citRows, sigCounts] = await Promise.all([
    db
      .select({
        id: leadCitations.id,
        leadId: leadCitations.leadId,
        subject: leadCitations.subject,
        sourceId: leadCitations.sourceId,
        url: leadCitations.url,
        quote: leadCitations.quote,
        verified: leadCitations.verified,
        verificationMethod: leadCitations.verificationMethod,
        verifiedAt: leadCitations.verifiedAt,
      })
      .from(leadCitations)
      .where(and(inArray(leadCitations.leadId, leadIds), eq(leadCitations.verified, true))),
    db
      .select({
        companyId: signals.companyId,
        count: sql<number>`count(*)::int`,
      })
      .from(signals)
      .where(inArray(signals.companyId, companyIds))
      .groupBy(signals.companyId),
  ]);

  const citationsByLead = new Map<string, LeadCitationSummary[]>();
  for (const c of citRows) {
    const list = citationsByLead.get(c.leadId) ?? [];
    list.push({
      id: c.id,
      subject: c.subject,
      sourceId: c.sourceId,
      url: c.url,
      quote: c.quote,
      verified: c.verified,
      verificationMethod: c.verificationMethod,
      verifiedAt: c.verifiedAt ? c.verifiedAt.toISOString() : null,
    });
    citationsByLead.set(c.leadId, list);
  }

  const signalCountByCompany = new Map<string, number>(
    sigCounts.map((s) => [s.companyId, s.count]),
  );

  return ok(
    filtered.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      companyName: r.companyName,
      companyDomain: r.companyDomain,
      industry: r.industry,
      hqCountry: r.hqCountry,
      stage: r.stage,
      tier: r.tier,
      fitScore: r.fitScore,
      intentScore: r.intentScore,
      compositeScore: r.compositeScore,
      excluded: r.excluded,
      exclusionReason: r.exclusionReason,
      isDemo: r.isDemo,
      createdAt: (r.createdAt ?? new Date()).toISOString(),
      person: r.personId
        ? {
            id: r.personId,
            fullName: r.personFullName ?? '',
            title: r.personTitle,
            seniority: r.personSeniority,
          }
        : null,
      citations: citationsByLead.get(r.id) ?? [],
      signalCount: signalCountByCompany.get(r.companyId) ?? 0,
    })),
  );
}

export async function getLeadDetailForOrg(
  orgId: string,
  leadId: string,
): Promise<Result<LeadDetailRecord, AppError>> {
  const db = getDb();
  const [row] = await db
    .select({
      id: leads.id,
      icpVersionId: leads.icpVersionId,
      ownerType: leads.ownerType,
      companyId: companies.id,
      companyName: companies.name,
      companyDomain: companies.domain,
      industry: companies.industry,
      hqCountry: companies.hqCountry,
      hqLocation: companies.hqLocation,
      employeeCount: companies.employeeCount,
      companyDescription: companies.description,
      stage: leads.stage,
      tier: leads.tier,
      fitScore: leads.fitScore,
      intentScore: leads.intentScore,
      compositeScore: leads.compositeScore,
      excluded: leads.excluded,
      exclusionReason: leads.exclusionReason,
      isDemo: leads.isDemo,
      createdAt: leads.createdAt,
      personId: people.id,
      personFullName: people.fullName,
      personTitle: people.title,
      personSeniority: people.seniority,
    })
    .from(leads)
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .leftJoin(people, eq(leads.primaryPersonId, people.id))
    .where(and(eq(leads.id, leadId), eq(leads.orgId, orgId)))
    .limit(1);

  if (!row) return err(new AppError('NOT_FOUND', 'Lead not found'));

  const [citRows, sigRows, pipeRows, auditRows] = await Promise.all([
    db
      .select()
      .from(leadCitations)
      .where(and(eq(leadCitations.leadId, leadId), eq(leadCitations.verified, true))),
    db
      .select()
      .from(signals)
      .where(eq(signals.companyId, row.companyId))
      .orderBy(desc(signals.detectedAt))
      .limit(20),
    db
      .select()
      .from(pipelineEvents)
      .where(eq(pipelineEvents.leadId, leadId))
      .orderBy(desc(pipelineEvents.createdAt))
      .limit(30),
    db
      .select()
      .from(auditLog)
      .where(eq(auditLog.leadId, leadId))
      .orderBy(desc(auditLog.ts))
      .limit(30),
  ]);

  return ok({
    id: row.id,
    icpVersionId: row.icpVersionId,
    ownerType: row.ownerType,
    companyId: row.companyId,
    companyName: row.companyName,
    companyDomain: row.companyDomain,
    industry: row.industry,
    hqCountry: row.hqCountry,
    hqLocation: row.hqLocation,
    employeeCount: row.employeeCount,
    companyDescription: row.companyDescription,
    stage: row.stage,
    tier: row.tier,
    fitScore: row.fitScore,
    intentScore: row.intentScore,
    compositeScore: row.compositeScore,
    excluded: row.excluded,
    exclusionReason: row.exclusionReason,
    isDemo: row.isDemo,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
    person: row.personId
      ? {
          id: row.personId,
          fullName: row.personFullName ?? '',
          title: row.personTitle,
          seniority: row.personSeniority,
        }
      : null,
    citations: citRows.map((c) => ({
      id: c.id,
      subject: c.subject,
      sourceId: c.sourceId,
      url: c.url,
      quote: c.quote,
      verified: c.verified,
      verificationMethod: c.verificationMethod,
      verifiedAt: c.verifiedAt ? c.verifiedAt.toISOString() : null,
    })),
    signalCount: sigRows.length,
    signals: sigRows.map((s) => ({
      id: s.id,
      type: s.type,
      title: s.title,
      detail: s.detail,
      quote: s.quote,
      createdAt: (s.detectedAt ?? new Date()).toISOString(),
    })),
    pipelineEvents: pipeRows.map((p) => ({
      id: p.id,
      fromStage: p.fromStage,
      toStage: p.toStage,
      actorType: p.actorType,
      reason: p.reason,
      createdAt: (p.createdAt ?? new Date()).toISOString(),
    })),
    auditEntries: auditRows.map((a) => ({
      id: String(a.id),
      actorType: a.actorType,
      action: a.action,
      details: (a.details ?? null) as Record<string, unknown> | null,
      createdAt: (a.ts ?? new Date()).toISOString(),
    })),
  });
}

export async function updateLeadStageByRep(args: {
  orgId: string;
  leadId: string;
  userId: string;
  stage: LeadStage;
}): Promise<Result<{ id: string; stage: string }, AppError>> {
  const db = getDb();
  const [existing] = await db
    .select({ id: leads.id, stage: leads.stage })
    .from(leads)
    .where(and(eq(leads.id, args.leadId), eq(leads.orgId, args.orgId)))
    .limit(1);

  if (!existing) return err(new AppError('NOT_FOUND', 'Lead not found'));

  await db.transaction(async (tx) => {
    await tx
      .update(leads)
      .set({
        stage: args.stage,
        ownerType: 'rep',
        ownerUserId: args.userId,
        updatedAt: new Date(),
      })
      .where(eq(leads.id, args.leadId));

    await tx.insert(pipelineEvents).values({
      orgId: args.orgId,
      leadId: args.leadId,
      fromStage: existing.stage,
      toStage: args.stage,
      actorType: 'rep',
      actorId: args.userId,
      reason: 'Stage updated by rep',
    });

    await tx.insert(auditLog).values({
      orgId: args.orgId,
      actorType: 'rep',
      actorId: args.userId,
      action: 'lead_stage_updated',
      entity: 'lead',
      entityId: args.leadId,
      leadId: args.leadId,
      details: { fromStage: existing.stage, toStage: args.stage },
    });
  });

  return ok({ id: args.leadId, stage: args.stage });
}
