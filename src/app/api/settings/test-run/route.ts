import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { emitAgentEvent } from '@/lib/events';
import { jsonError, jsonOk } from '@/lib/http/api-response';
import { createLlmClient } from '@/lib/llm';

const testRunSchema = z.object({
  status: z.string(),
  check: z.literal('ok'),
});

export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) return jsonError(auth.error);

  const runId = randomUUID();
  const orgId = auth.value.orgId;

  await emitAgentEvent({
    orgId,
    runId,
    type: 'reason',
    message: 'Developer test run started',
    data: { kind: 'test_run', step: 'start' },
  });

  const llm = createLlmClient();
  const res = await llm.generateObject({
    system: 'Return a JSON object with status="ready" and check="ok".',
    prompt: 'Respond with the health check object.',
    schema: testRunSchema,
    telemetry: {
      orgId,
      runId,
      operation: 'settings.test_run',
    },
  });

  if (!res.ok) {
    await emitAgentEvent({
      orgId,
      runId,
      type: 'error',
      message: res.error.message,
      data: { code: res.error.code },
    });
    return jsonError(res.error);
  }

  await emitAgentEvent({
    orgId,
    runId,
    type: 'reason',
    message: 'Developer test run completed',
    data: { kind: 'test_run', step: 'done', result: res.value },
  });

  return jsonOk({ runId, result: res.value });
}
