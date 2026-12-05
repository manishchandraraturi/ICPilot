import { createHash } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import {
  companies,
  intake,
  leads,
  outreachMessages,
  people,
  sequences,
  signals,
  sources,
} from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { createLlmClient } from '@/lib/llm/client';
import { err, ok, type Result } from '@/lib/result';
import {
  DEFAULT_SEQUENCE_BLUEPRINT,
  buildVariantId,
  extractValuePropositions,
  resolvePersonaRule,
} from './templates';
import { validateOutreachDraft } from './validator';

type LlmClient = ReturnType<typeof createLlmClient>;

const DraftStepOutputSchema = z.object({
  subject: z.string().max(160).nullable(),
  body: z.string().min(10).max(2000),
  valuePropId: z.string().min(1),
  signalIds: z.array(z.string()).min(1).max(10),
});

const ReviewerOutputSchema = z.object({
  riskFlags: z.array(z.string().max(240)).max(10),
});

export function computeOutreachBodyHash(subject: string | null | undefined, body: string): string {
  return createHash('sha256')
    .update(`${(subject ?? '').trim()}\n${body.trim()}`, 'utf8')
    .digest('hex');
}

export async function generateSequenceForLead(args: {
  orgId: string;
  leadId: string;
  runId?: string;
  stepCount?: number;
  llmClient?: LlmClient;
}): Promise<Result<{ sequenceId: string; messageIds: string[]; stepCount: number }, AppError>> {
  const db = getDb();
  const [lead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, args.leadId), eq(leads.orgId, args.orgId)))
    .limit(1);
  if (!lead) return err(new AppError('NOT_FOUND', 'Lead not found'));

  const [company] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.id, lead.companyId), eq(companies.orgId, args.orgId)))
    .limit(1);
  if (!company) return err(new AppError('NOT_FOUND', 'Company not found'));

  const [person] = await db
    .select()
    .from(people)
    .where(and(eq(people.companyId, company.id), eq(people.orgId, args.orgId)))
    .limit(1);

  const signalRows = await db
    .select({
      id: signals.id,
      type: signals.type,
      title: signals.title,
      detail: signals.detail,
      quote: signals.quote,
      sourceUrl: sources.url,
    })
    .from(signals)
    .innerJoin(sources, eq(signals.sourceId, sources.id))
    .where(and(eq(signals.orgId, args.orgId), eq(signals.companyId, company.id), eq(signals.isDemo, false)))
    .orderBy(desc(signals.detectedAt))
    .limit(10);

  if (signalRows.length === 0) {
    return err(
      new AppError('VALIDATION', 'Lead requires at least one verified signal before generating outreach'),
    );
  }

  const [intakeRow] = await db
    .select()
    .from(intake)
    .where(eq(intake.orgId, args.orgId))
    .orderBy(desc(intake.updatedAt))
    .limit(1);

  const personaRule = resolvePersonaRule(person?.title, person?.seniority);
  const valueProps = extractValuePropositions((intakeRow?.data ?? {}) as Record<string, never>);
  const stepCount = Math.min(5, Math.max(3, args.stepCount ?? 5));
  const blueprintSteps = DEFAULT_SEQUENCE_BLUEPRINT.slice(0, stepCount);
  const llm = args.llmClient ?? createLlmClient();

  const availableSignals = signalRows.map((s) => ({
    id: s.id,
    title: s.title,
    quote: s.quote ?? s.title,
    detail: s.detail,
  }));

  const [seq] = await db
    .insert(sequences)
    .values({
      orgId: args.orgId,
      leadId: lead.id,
      personId: person?.id ?? null,
      status: 'active',
    })
    .returning();
  if (!seq) return err(new AppError('INTERNAL', 'Failed to create sequence'));

  const messageIds: string[] = [];

  for (const step of blueprintSteps) {
    let draft: z.infer<typeof DraftStepOutputSchema> | null = null;
    let feedback = '';
    const riskFlags: string[] = [];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const prompt = [
        `Draft step ${step.stepIndex} (${step.channel}) for ${company.name} (${person?.fullName ?? 'Buyer'}, ${person?.title ?? 'Decision Maker'}).`,
        `Persona tone: ${personaRule.tone}. Max words: ${step.channel === 'linkedin' ? personaRule.linkedinMaxWords : personaRule.emailMaxWords}. Max CTAs: 1.`,
        `Goal: ${step.goal}`,
        `Value props: ${valueProps.map((v) => `${v.id}: ${v.statement}`).join(' | ')}`,
        `Verified signals:\n${availableSignals.map((s) => `<source id="${s.id}">${s.title}: ${s.quote}</source>`).join('\n')}`,
        feedback ? `Fix these validator violations from prior attempt: ${feedback}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const res = await llm.generateObject({
        schema: DraftStepOutputSchema,
        prompt,
        telemetry: { orgId: args.orgId, runId: args.runId, operation: 'outreach_draft' },
      });
      if (!res.ok) return err(res.error);

      draft = res.value;
      const check = validateOutreachDraft({
        draft: {
          channel: step.channel,
          subject: draft.subject,
          body: draft.body,
          signalIds: draft.signalIds,
        },
        personaRule,
        availableSignals,
      });

      if (check.valid) {
        feedback = '';
        break;
      }
      feedback = check.violations.map((v) => `${v.code}: ${v.message}`).join('; ');
      if (attempt === 2) {
        for (const v of check.violations) {
          riskFlags.push(`Validator: ${v.message}`);
        }
      }
    }

    if (!draft) continue;

    const revRes = await llm.generateObject({
      schema: ReviewerOutputSchema,
      prompt: `Review this outreach draft for factual grounding against the verified signals. Return riskFlags if any claim is ungrounded.\nDraft: ${draft.subject ?? ''} ${draft.body}\nSignals: ${availableSignals.map((s) => s.quote).join(' | ')}`,
      telemetry: { orgId: args.orgId, runId: args.runId, operation: 'outreach_review' },
    });
    if (revRes.ok) {
      for (const rf of revRes.value.riskFlags) {
        riskFlags.push(rf);
      }
    }

    const bodyHash = computeOutreachBodyHash(draft.subject, draft.body);
    const variantId = buildVariantId({
      templateId: step.templateId,
      channel: step.channel,
      valuePropId: draft.valuePropId,
    });

    const [msg] = await db
      .insert(outreachMessages)
      .values({
        orgId: args.orgId,
        sequenceId: seq.id,
        leadId: lead.id,
        step: step.stepIndex,
        channel: step.channel,
        variantId,
        subject: draft.subject,
        body: draft.body,
        bodyHash,
        signalIds: draft.signalIds,
        status: 'needs_review',
        riskFlags,
      })
      .returning({ id: outreachMessages.id });

    if (msg) messageIds.push(msg.id);
  }

  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId,
    type: 'reason',
    message: `Generated ${messageIds.length}-step outreach sequence for ${company.name}`,
    data: { sequenceId: seq.id, leadId: lead.id, stepCount: messageIds.length },
  });

  return ok({ sequenceId: seq.id, messageIds, stepCount: messageIds.length });
}
