import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { logger } from '@/lib/logger';
import { ok, type Result } from '@/lib/result';
import { isNeo4jConfigured } from './neo4j';
import {
  upsertCompanyNode,
  upsertCompetitorNode,
  upsertPersonNode,
  upsertProductNode,
  upsertSignalNode,
  writeCompetesWithEdge,
  writeHasSignalEdge,
  writeMatchedToEdge,
  writeUsesEdge,
  writeWorksAtEdge,
  type CypherWriteRunner,
} from './writers';

/**
 * Best-effort graph sync after a non-excluded lead is persisted to Postgres (D8).
 * Never throws or fails the caller if Neo4j is unconfigured or unreachable.
 */
export async function syncDiscoveredLeadToGraph(
  args: {
    orgId: string;
    product: { id: string; name: string };
    company: {
      id: string;
      name: string;
      domain: string | null;
      industry: string | null;
      naics: string | null;
      employeeCount: number | null;
      hqCountry: string | null;
      isDemo: boolean;
    };
    lead: {
      fitScore: number | null;
      intentScore: number | null;
      tier: string | null;
      icpVersionId: string | null;
      excluded: boolean;
    };
    person?: {
      id: string;
      fullName: string;
      title: string | null;
      seniority: string | null;
      linkedinUrl: string | null;
      sourceUrl: string;
    } | null;
    signal?: {
      id: string;
      type: string;
      title: string;
      sourceUrl: string;
      strength: number;
      detectedAt: string;
    } | null;
  },
  runner?: CypherWriteRunner,
): Promise<Result<{ synced: boolean }, AppError>> {
  if (args.lead.excluded || (!runner && !isNeo4jConfigured())) {
    return ok({ synced: false });
  }

  try {
    await upsertProductNode({ id: args.product.id, orgId: args.orgId, name: args.product.name }, runner);
    await upsertCompanyNode(
      {
        id: args.company.id,
        orgId: args.orgId,
        name: args.company.name,
        domain: args.company.domain,
        industry: args.company.industry,
        naics: args.company.naics,
        employeeCount: args.company.employeeCount,
        hqCountry: args.company.hqCountry,
        tier: args.lead.tier,
        isDemo: args.company.isDemo,
      },
      runner,
    );
    await writeMatchedToEdge(
      {
        orgId: args.orgId,
        companyId: args.company.id,
        productId: args.product.id,
        fit: args.lead.fitScore,
        intent: args.lead.intentScore,
        tier: args.lead.tier,
        icpVersionId: args.lead.icpVersionId,
      },
      runner,
    );

    if (args.person) {
      await upsertPersonNode(
        {
          id: args.person.id,
          orgId: args.orgId,
          name: args.person.fullName,
          title: args.person.title,
          seniority: args.person.seniority,
          linkedinUrl: args.person.linkedinUrl,
        },
        runner,
      );
      await writeWorksAtEdge(
        {
          orgId: args.orgId,
          personId: args.person.id,
          companyId: args.company.id,
          title: args.person.title,
          sourceUrl: args.person.sourceUrl,
        },
        runner,
      );
    }

    if (args.signal) {
      await upsertSignalNode(
        {
          id: args.signal.id,
          orgId: args.orgId,
          type: args.signal.type,
          title: args.signal.title,
          sourceUrl: args.signal.sourceUrl,
          strength: args.signal.strength,
          detectedAt: args.signal.detectedAt,
        },
        runner,
      );
      await writeHasSignalEdge(
        { orgId: args.orgId, companyId: args.company.id, signalId: args.signal.id },
        runner,
      );
    }

    await emitAgentEvent({
      orgId: args.orgId,
      type: 'graph',
      message: `Synced lead ${args.company.name} to Neo4j`,
      data: { companyId: args.company.id },
    });

    return ok({ synced: true });
  } catch (error) {
    logger.warn({ orgId: args.orgId, err: String(error) }, 'best-effort lead graph sync failed');
    return ok({ synced: false });
  }
}

/**
 * Best-effort graph sync after a competitor is persisted to Postgres (D8).
 */
export async function syncCompetitorToGraph(
  args: {
    orgId: string;
    product: { id: string; name: string };
    competitor: { id: string; name: string; category: string; domain: string | null };
  },
  runner?: CypherWriteRunner,
): Promise<Result<{ synced: boolean }, AppError>> {
  if (!runner && !isNeo4jConfigured()) {
    return ok({ synced: false });
  }

  try {
    await upsertProductNode({ id: args.product.id, orgId: args.orgId, name: args.product.name }, runner);
    await upsertCompetitorNode(
      {
        id: args.competitor.id,
        orgId: args.orgId,
        name: args.competitor.name,
        category: args.competitor.category,
        domain: args.competitor.domain,
      },
      runner,
    );
    await writeCompetesWithEdge(
      {
        orgId: args.orgId,
        competitorId: args.competitor.id,
        productId: args.product.id,
        category: args.competitor.category,
      },
      runner,
    );

    await emitAgentEvent({
      orgId: args.orgId,
      type: 'graph',
      message: `Synced competitor ${args.competitor.name} to Neo4j`,
      data: { competitorId: args.competitor.id },
    });

    return ok({ synced: true });
  } catch (error) {
    logger.warn({ orgId: args.orgId, err: String(error) }, 'best-effort competitor graph sync failed');
    return ok({ synced: false });
  }
}

/**
 * Best-effort graph sync for an ingested signal and optional competitor USES edge (D8, GRA-05).
 */
export async function syncSignalToGraph(
  args: {
    orgId: string;
    company: { id: string; name: string };
    signal: {
      id: string;
      type: string;
      title: string;
      sourceUrl: string;
      strength: number;
      detectedAt: string;
    };
    competitor?: {
      id: string;
      name: string;
      category: string;
      sourceUrl: string;
      quote: string;
    } | null;
  },
  runner?: CypherWriteRunner,
): Promise<Result<{ synced: boolean; usesSynced: boolean }, AppError>> {
  if (!runner && !isNeo4jConfigured()) {
    return ok({ synced: false, usesSynced: false });
  }

  try {
    await upsertCompanyNode(
      {
        id: args.company.id,
        orgId: args.orgId,
        name: args.company.name,
        domain: null,
        industry: null,
        naics: null,
        employeeCount: null,
        hqCountry: null,
        tier: null,
        isDemo: false,
      },
      runner,
    );
    await upsertSignalNode(
      {
        id: args.signal.id,
        orgId: args.orgId,
        type: args.signal.type,
        title: args.signal.title,
        sourceUrl: args.signal.sourceUrl,
        strength: args.signal.strength,
        detectedAt: args.signal.detectedAt,
      },
      runner,
    );
    await writeHasSignalEdge(
      { orgId: args.orgId, companyId: args.company.id, signalId: args.signal.id },
      runner,
    );

    let usesSynced = false;
    if (args.competitor && args.competitor.sourceUrl && args.competitor.quote) {
      await upsertCompetitorNode(
        {
          id: args.competitor.id,
          orgId: args.orgId,
          name: args.competitor.name,
          category: args.competitor.category,
          domain: null,
        },
        runner,
      );
      await writeUsesEdge(
        {
          orgId: args.orgId,
          companyId: args.company.id,
          competitorId: args.competitor.id,
          sourceUrl: args.competitor.sourceUrl,
        },
        runner,
      );
      usesSynced = true;
    }

    return ok({ synced: true, usesSynced });
  } catch (error) {
    logger.warn({ orgId: args.orgId, err: String(error) }, 'best-effort signal graph sync failed');
    return ok({ synced: false, usesSynced: false });
  }
}
