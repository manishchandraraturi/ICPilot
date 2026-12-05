import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import {
  auditLog,
  companies,
  leadCitations,
  leads,
  people,
  pipelineEvents,
  signals,
} from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { syncDiscoveredLeadToGraph } from '@/lib/graph';
import type { IcpFields } from '@/lib/icp/schema';
import { logger } from '@/lib/logger';
import { err, ok, type Result } from '@/lib/result';
import type { CandidateVerificationOutcome, VerifiedLeadCitation } from './citation-verifier';
import { evaluateNegativeSignals, type NegativeSignalContext } from './negative-signals';
import { matchPersonToIcpPersonas } from './persona-match';
import type { DiscoveryCandidate } from './schema';

export interface PersistCandidateArgs {
  orgId: string;
  runId: string;
  productId: string;
  icpVersionId: string;
  verification: CandidateVerificationOutcome;
  negativeContext: NegativeSignalContext;
  icpPersonas: IcpFields['personas'];
}

export interface PersistCandidateResult {
  saved: boolean;
  leadId?: string;
  excluded?: boolean;
  reason?: string;
}

type DbTx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

async function upsertCompanyTx(
  tx: DbTx,
  orgId: string,
  candidate: DiscoveryCandidate,
): Promise<string> {
  if (candidate.domain) {
    const [row] = await tx
      .insert(companies)
      .values({
        orgId,
        name: candidate.company,
        domain: candidate.domain,
        industry: candidate.industry,
        naics: candidate.naics,
        employeeCount: candidate.employee_count,
        hqLocation: candidate.hq_location,
        hqCountry: candidate.hq_country,
        description: candidate.description,
        isDemo: false,
      })
      .onConflictDoUpdate({
        target: [companies.orgId, companies.domain],
        set: {
          name: candidate.company,
          industry: candidate.industry,
          naics: candidate.naics,
          employeeCount: candidate.employee_count,
          hqLocation: candidate.hq_location,
          hqCountry: candidate.hq_country,
          description: candidate.description,
        },
      })
      .returning({ id: companies.id });
    if (row) return row.id;
  }

  const [existing] = await tx
    .select({ id: companies.id })
    .from(companies)
    .where(and(eq(companies.orgId, orgId), sql`lower(${companies.name}) = ${candidate.company.toLowerCase()}`))
    .limit(1);
  if (existing) return existing.id;

  const [inserted] = await tx
    .insert(companies)
    .values({
      orgId,
      name: candidate.company,
      domain: candidate.domain,
      industry: candidate.industry,
      naics: candidate.naics,
      employeeCount: candidate.employee_count,
      hqLocation: candidate.hq_location,
      hqCountry: candidate.hq_country,
      description: candidate.description,
      isDemo: false,
    })
    .returning({ id: companies.id });
  if (!inserted) {
    throw new Error('Failed to insert company');
  }
  return inserted.id;
}

async function upsertLeadTx(args: {
  tx: DbTx;
  orgId: string;
  productId: string;
  icpVersionId: string;
  companyId: string;
  primaryPersonId: string | null;
  excluded: boolean;
  exclusionReason: string | null;
  exclusionSourceId: string | null;
}): Promise<string> {
  const [existing] = await args.tx
    .select({ id: leads.id })
    .from(leads)
    .where(and(eq(leads.productId, args.productId), eq(leads.companyId, args.companyId)))
    .limit(1);

  if (existing) {
    await args.tx
      .update(leads)
      .set({
        icpVersionId: args.icpVersionId,
        primaryPersonId: args.primaryPersonId,
        excluded: args.excluded,
        exclusionReason: args.exclusionReason,
        exclusionSourceId: args.exclusionSourceId,
        updatedAt: new Date(),
      })
      .where(eq(leads.id, existing.id));
    return existing.id;
  }

  const [inserted] = await args.tx
    .insert(leads)
    .values({
      orgId: args.orgId,
      productId: args.productId,
      icpVersionId: args.icpVersionId,
      companyId: args.companyId,
      primaryPersonId: args.primaryPersonId,
      stage: 'matched',
      excluded: args.excluded,
      exclusionReason: args.exclusionReason,
      exclusionSourceId: args.exclusionSourceId,
      ownerType: 'ai',
      isDemo: false,
    })
    .returning({ id: leads.id });
  if (!inserted) {
    throw new Error('Failed to insert lead');
  }
  return inserted.id;
}

async function insertCitationsAndEventsTx(args: {
  tx: DbTx;
  orgId: string;
  runId: string;
  leadId: string;
  companyId: string;
  candidate: DiscoveryCandidate;
  citations: VerifiedLeadCitation[];
  excluded: boolean;
  exclusionReason: string | null;
}): Promise<void> {
  if (args.citations.length > 0) {
    await args.tx.insert(leadCitations).values(
      args.citations.map((c) => ({
        orgId: args.orgId,
        leadId: args.leadId,
        subject: c.subject,
        sourceId: c.sourceId,
        url: c.url,
        quote: c.quote,
        verified: true,
        verificationMethod: c.verificationMethod,
        verifiedAt: new Date(c.verifiedAt),
      })),
    );
  }

  const signalCit = args.citations.find((c) => c.subject === 'signal');
  if (args.candidate.signal && signalCit) {
    await args.tx.insert(signals).values({
      orgId: args.orgId,
      companyId: args.companyId,
      type: args.candidate.signal.type,
      title: args.candidate.signal.title,
      detail: args.candidate.signal.detail,
      sourceId: signalCit.sourceId,
      quote: signalCit.quote,
      isDemo: false,
    });
  }

  await args.tx.insert(pipelineEvents).values({
    orgId: args.orgId,
    leadId: args.leadId,
    fromStage: null,
    toStage: 'matched',
    actorType: 'ai',
    actorId: args.runId,
    reason: args.excluded ? `Excluded: ${args.exclusionReason}` : 'Matched via ICP discovery',
  });

  await args.tx.insert(auditLog).values({
    orgId: args.orgId,
    actorType: 'ai',
    actorId: args.runId,
    action: 'lead_discovered',
    entity: 'lead',
    entityId: args.leadId,
    leadId: args.leadId,
    details: {
      company: args.candidate.company,
      excluded: args.excluded,
      citationCount: args.citations.length,
    },
  });
}

/**
 * Atomically persists a citation-verified discovery candidate, or emits a
 * `cite_reject` event without saving when verification fails (DIS-03, DIS-04, DIS-05).
 */
export async function persistVerifiedDiscoveryCandidate(
  args: PersistCandidateArgs,
): Promise<Result<PersistCandidateResult, AppError>> {
  if (!args.verification.accepted) {
    await emitAgentEvent({
      orgId: args.orgId,
      runId: args.runId,
      type: 'cite_reject',
      message: `Rejected candidate ${args.verification.company}: ${args.verification.rejectionReason}`,
      data: {
        company: args.verification.company,
        reason: args.verification.rejectionReason,
      },
    });
    return ok({ saved: false, reason: args.verification.rejectionReason });
  }

  const { candidate, citations } = args.verification;
  const verdict = evaluateNegativeSignals(candidate, args.negativeContext);
  const companyCitation = citations.find((c) => c.subject === 'company') ?? citations[0];

  let matchedPerson = candidate.person;
  if (matchedPerson) {
    const personaMatch = matchPersonToIcpPersonas(
      { title: matchedPerson.title, seniority: matchedPerson.seniority },
      args.icpPersonas,
    );
    if (!personaMatch.matched) {
      matchedPerson = null;
    }
  }

  try {
    const { persistedLeadId, companyId, personId } = await getDb().transaction(async (tx) => {
      const cid = await upsertCompanyTx(tx, args.orgId, candidate);

      let pid: string | null = null;
      if (matchedPerson) {
        const [personRow] = await tx
          .insert(people)
          .values({
            orgId: args.orgId,
            companyId: cid,
            fullName: matchedPerson.full_name,
            title: matchedPerson.title,
            seniority: matchedPerson.seniority,
            linkedinUrl: matchedPerson.linkedin_url,
            isDemo: false,
          })
          .returning({ id: people.id });
        pid = personRow?.id ?? null;
      }

      const lid = await upsertLeadTx({
        tx,
        orgId: args.orgId,
        productId: args.productId,
        icpVersionId: args.icpVersionId,
        companyId: cid,
        primaryPersonId: pid,
        excluded: verdict.excluded,
        exclusionReason: verdict.reason,
        exclusionSourceId: verdict.excluded ? (companyCitation?.sourceId ?? null) : null,
      });

      await insertCitationsAndEventsTx({
        tx,
        orgId: args.orgId,
        runId: args.runId,
        leadId: lid,
        companyId: cid,
        candidate,
        citations,
        excluded: verdict.excluded,
        exclusionReason: verdict.reason,
      });

      return { persistedLeadId: lid, companyId: cid, personId: pid };
    });

    const leadId = persistedLeadId;
    await syncDiscoveredLeadToGraph({
      orgId: args.orgId,
      product: { id: args.productId, name: 'Product' },
      company: {
        id: companyId,
        name: candidate.company,
        domain: candidate.domain,
        industry: candidate.industry,
        naics: candidate.naics,
        employeeCount: candidate.employee_count,
        hqCountry: candidate.hq_country,
        isDemo: false,
      },
      lead: {
        fitScore: null,
        intentScore: null,
        tier: null,
        icpVersionId: args.icpVersionId,
        excluded: verdict.excluded,
      },
      person:
        matchedPerson && personId
          ? {
              id: personId,
              fullName: matchedPerson.full_name,
              title: matchedPerson.title,
              seniority: matchedPerson.seniority,
              linkedinUrl: matchedPerson.linkedin_url,
              sourceUrl: matchedPerson.person_source_url,
            }
          : null,
    });

    await emitAgentEvent({
      orgId: args.orgId,
      runId: args.runId,
      type: 'cite_ok',
      message: `Saved lead ${candidate.company}${verdict.excluded ? ' (excluded)' : ''} with ${citations.length} verified citation(s)`,
      data: {
        leadId,
        company: candidate.company,
        excluded: verdict.excluded,
        exclusionReason: verdict.reason,
      },
    });

    return ok({
      saved: true,
      leadId,
      excluded: verdict.excluded,
      reason: verdict.reason ?? undefined,
    });
  } catch (error) {
    logger.error(
      { orgId: args.orgId, runId: args.runId, company: candidate.company, err: String(error) },
      'failed to persist verified discovery candidate',
    );
    return err(new AppError('INTERNAL', 'Failed to persist verified discovery candidate'));
  }
}
