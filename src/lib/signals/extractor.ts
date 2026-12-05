import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { createLlmClient } from '@/lib/llm/client';
import { err, ok, type Result } from '@/lib/result';
import {
  signalExtractionOutputSchema,
  type ExtractedCompetitorUsage,
  type ExtractedSignalItem,
  type SignalExtractionOutput,
} from './schema';

type LlmClient = ReturnType<typeof createLlmClient>;

function formatSourcesForPrompt(
  sources: Array<{ id: string; url: string; title: string | null; text: string }>,
): string {
  return sources
    .map(
      (s) =>
        `<source id="${s.id}" url="${s.url}"${s.title ? ` title="${s.title}"` : ''}>\n${s.text.slice(0, 6000)}\n</source>`,
    )
    .join('\n\n');
}

export interface ExtractSignalsFromSourcesArgs {
  orgId: string;
  runId?: string;
  companyName: string;
  companyDomain?: string | null;
  sources: Array<{
    id: string;
    url: string;
    title: string | null;
    sourceType: string;
    text: string;
    fetchedAt: string;
  }>;
  competitorNames?: string[];
  llmClient?: LlmClient;
}

/**
 * Extracts structured buying/risk signals and competitor product usages
 * from untrusted fetched sources wrapped in <source> delimiters.
 */
export async function extractSignalsFromSources(
  args: ExtractSignalsFromSourcesArgs,
): Promise<Result<SignalExtractionOutput, AppError>> {
  if (args.sources.length === 0) {
    return ok({ signals: [], competitor_usages: [] });
  }

  const allowedUrls = new Set(args.sources.map((s) => s.url));
  const formattedSources = formatSourcesForPrompt(
    args.sources.map((s) => ({
      id: s.id,
      url: s.url,
      title: s.title,
      text: s.text,
    })),
  );

  const competitorHint =
    args.competitorNames && args.competitorNames.length > 0
      ? `Known competitors to watch for: ${args.competitorNames.join(', ')}.`
      : 'Watch for any explicit competitor product usage.';

  const prompt = [
    `Extract verifiable buying/risk signals and competitor product usage for "${args.companyName}"${args.companyDomain ? ` (${args.companyDomain})` : ''}.`,
    competitorHint,
    'Rules:',
    '1. Only extract signals of types: funding, job_posting, exec_hire, tech_change, churn_risk, renewal_window, competitor_negative, pricing_change, press_mention, hiring_freeze.',
    '2. Every signal and competitor_usage MUST copy a verbatim quote (8..400 chars) from <source> and cite its exact source_url.',
    '3. Do NOT invent facts, quotes, or URLs.',
    '',
    formattedSources,
  ].join('\n');

  const client = args.llmClient ?? createLlmClient();
  const res = await client.generateObject({
    schema: signalExtractionOutputSchema,
    prompt,
    telemetry: {
      orgId: args.orgId,
      runId: args.runId,
      operation: 'signal_extraction',
    },
  });

  if (!res.ok) {
    return err(res.error);
  }

  const filtered: SignalExtractionOutput = {
    signals: res.value.signals.filter((s: ExtractedSignalItem) => allowedUrls.has(s.source_url)),
    competitor_usages: res.value.competitor_usages.filter((u: ExtractedCompetitorUsage) =>
      allowedUrls.has(u.source_url),
    ),
  };

  await emitAgentEvent({
    orgId: args.orgId,
    runId: args.runId,
    type: 'reason',
    message: `Extracted ${filtered.signals.length} signal(s) and ${filtered.competitor_usages.length} competitor usage(s) for ${args.companyName}`,
    data: {
      companyName: args.companyName,
      signalsCount: filtered.signals.length,
      usagesCount: filtered.competitor_usages.length,
    },
  });

  return ok(filtered);
}
