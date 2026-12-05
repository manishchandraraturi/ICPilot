import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { companies, leads, outreachMessages, people, signals, sources } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { ok, type Result } from '@/lib/result';
import type { OutreachChannel, OutreachMessageStatus } from './types';

export interface OutreachSignalExcerpt {
  id: string;
  type: string;
  title: string;
  quote: string | null;
  sourceUrl: string;
}

export interface OutreachQueueItem {
  id: string;
  leadId: string;
  companyName: string;
  personName: string | null;
  personTitle: string | null;
  linkedinUrl: string | null;
  stepIndex: number;
  channel: OutreachChannel;
  variantId: string;
  subject: string | null;
  body: string;
  status: OutreachMessageStatus;
  riskFlags: string[];
  signals: OutreachSignalExcerpt[];
  isDemo: boolean;
}

export interface OutreachCandidateLead {
  leadId: string;
  companyName: string;
}

export async function listOutreachQueueForOrg(
  orgId: string,
  includeDemo = false,
): Promise<Result<{ messages: OutreachQueueItem[]; candidateLeads: OutreachCandidateLead[] }, AppError>> {
  const db = getDb();
  const msgRows = await db
    .select({
      id: outreachMessages.id,
      leadId: outreachMessages.leadId,
      companyId: leads.companyId,
      companyName: companies.name,
      personName: people.fullName,
      personTitle: people.title,
      linkedinUrl: people.linkedinUrl,
      stepIndex: outreachMessages.step,
      channel: outreachMessages.channel,
      variantId: outreachMessages.variantId,
      subject: outreachMessages.subject,
      body: outreachMessages.body,
      status: outreachMessages.status,
      riskFlags: outreachMessages.riskFlags,
      signalIds: outreachMessages.signalIds,
      isDemo: leads.isDemo,
    })
    .from(outreachMessages)
    .innerJoin(leads, eq(outreachMessages.leadId, leads.id))
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .leftJoin(people, eq(people.companyId, companies.id))
    .where(
      includeDemo
        ? eq(outreachMessages.orgId, orgId)
        : and(eq(outreachMessages.orgId, orgId), eq(leads.isDemo, false)),
    )
    .orderBy(desc(outreachMessages.createdAt))
    .limit(100);

  const sigRows = await db
    .select({
      id: signals.id,
      type: signals.type,
      title: signals.title,
      quote: signals.quote,
      sourceUrl: sources.url,
    })
    .from(signals)
    .innerJoin(sources, eq(signals.sourceId, sources.id))
    .where(eq(signals.orgId, orgId))
    .limit(200);

  const sigMap = new Map(sigRows.map((s) => [s.id, s]));

  const messages: OutreachQueueItem[] = msgRows.map((m) => {
    const ids = Array.isArray(m.signalIds) ? (m.signalIds as string[]) : [];
    const hydratedSignals = ids
      .map((id) => sigMap.get(id))
      .filter((s): s is OutreachSignalExcerpt => s !== undefined);

    return {
      id: m.id,
      leadId: m.leadId,
      companyName: m.companyName,
      personName: m.personName,
      personTitle: m.personTitle,
      linkedinUrl: m.linkedinUrl,
      stepIndex: m.stepIndex,
      channel: m.channel as OutreachChannel,
      variantId: m.variantId,
      subject: m.subject,
      body: m.body,
      status: m.status as OutreachMessageStatus,
      riskFlags: Array.isArray(m.riskFlags) ? (m.riskFlags as string[]) : [],
      signals: hydratedSignals,
      isDemo: m.isDemo,
    };
  });

  const candidateLeads = await db
    .select({
      leadId: leads.id,
      companyName: companies.name,
    })
    .from(leads)
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .where(and(eq(leads.orgId, orgId), eq(leads.isDemo, false), eq(leads.excluded, false)))
    .orderBy(desc(leads.createdAt))
    .limit(50);

  return ok({ messages, candidateLeads });
}
