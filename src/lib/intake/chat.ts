import { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { createLlmClient, type LlmClient } from '@/lib/llm';
import { err, ok, type Result } from '@/lib/result';
import { intakeChatTurnOutputSchema, mergeIntakeData } from './merge';
import {
  appendIntakeMessage,
  getOrCreateActiveIntake,
  listIntakeMessages,
  saveIntakeForm,
  type IntakeMessageRecord,
  type IntakeRecord,
} from './service';

const SYSTEM_PROMPT = [
  'You are an expert B2B GTM intake interviewer.',
  'Extract ONLY facts explicitly stated by the founder into `extracted`.',
  'CRITICAL: If the founder has not stated a field, set scalars to null and arrays to [].',
  'NEVER invent, assume, or guess pricing, ACV, customer names, features, or constraints.',
  'Write `assistant_reply` as a concise response acknowledging what was captured and asking ONE focused follow-up question targeting the highest-priority item in `missingFields` (or confirming readiness when completeness >= 0.70).',
].join(' ');

export async function runIntakeChatTurn(args: {
  orgId: string;
  userMessage: string;
  llmClient?: LlmClient;
}): Promise<
  Result<
    {
      userMessage: IntakeMessageRecord;
      assistantMessage: IntakeMessageRecord;
      messages: IntakeMessageRecord[];
      record: IntakeRecord;
    },
    AppError
  >
> {
  const active = await getOrCreateActiveIntake(args.orgId);
  if (!active.ok) return active;

  const historyRes = await listIntakeMessages(args.orgId, active.value.intakeId);
  if (!historyRes.ok) return historyRes;

  const recentHistory = historyRes.value
    .slice(-8)
    .map((m) => `${m.role}: ${m.content}`)
    .join('\n');

  const prompt = [
    `Current IntakeData JSON:\n${JSON.stringify(active.value.data)}`,
    `Missing fields: ${active.value.missingFields.join(', ') || 'none'}`,
    recentHistory ? `Recent conversation:\n${recentHistory}` : '',
    `<founder_input>\n${args.userMessage}\n</founder_input>`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const llm = args.llmClient ?? createLlmClient();
  const llmRes = await llm.generateObject({
    system: SYSTEM_PROMPT,
    prompt,
    schema: intakeChatTurnOutputSchema,
    telemetry: {
      orgId: args.orgId,
      runId: active.value.intakeId,
      operation: 'intake_chat_extraction',
    },
  });

  if (!llmRes.ok) {
    return err(llmRes.error);
  }

  const mergedData = mergeIntakeData(active.value.data, llmRes.value.extracted);
  const saved = await saveIntakeForm({
    orgId: args.orgId,
    productId: active.value.productId,
    data: mergedData,
  });
  if (!saved.ok) return saved;

  const userMsgRes = await appendIntakeMessage({
    orgId: args.orgId,
    intakeId: active.value.intakeId,
    role: 'user',
    content: args.userMessage,
  });
  if (!userMsgRes.ok) return userMsgRes;

  const assistantMsgRes = await appendIntakeMessage({
    orgId: args.orgId,
    intakeId: active.value.intakeId,
    role: 'assistant',
    content: llmRes.value.assistant_reply,
  });
  if (!assistantMsgRes.ok) return assistantMsgRes;

  await emitAgentEvent({
    orgId: args.orgId,
    runId: active.value.intakeId,
    type: 'reason',
    message: `Intake chat extracted fields (completeness ${Math.round(saved.value.completeness * 100)}%)`,
    data: {
      productId: saved.value.productId,
      completeness: saved.value.completeness,
      missingCount: saved.value.missingFields.length,
    },
  });

  const messages = [...historyRes.value, userMsgRes.value, assistantMsgRes.value];
  return ok({
    userMessage: userMsgRes.value,
    assistantMessage: assistantMsgRes.value,
    messages,
    record: saved.value,
  });
}
