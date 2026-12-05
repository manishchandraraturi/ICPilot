import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { generateSequenceForLead } from '@/lib/outreach';
import { ok } from '@/lib/result';

export const maxDuration = 60;

const GenerateOutreachBodySchema = z
  .object({
    leadIds: z.array(z.string().uuid()).min(1).max(10),
    stepCount: z.number().int().min(3).max(5).optional(),
  })
  .strict();

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return jsonError(auth.error);
  }

  let parsedBody: z.infer<typeof GenerateOutreachBodySchema>;
  try {
    const parsed = GenerateOutreachBodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return jsonError(new AppError('VALIDATION', 'Invalid outreach generate body'));
    }
    parsedBody = parsed.data;
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON body'));
  }

  const sequencesCreated = [];
  for (const leadId of parsedBody.leadIds) {
    const res = await generateSequenceForLead({
      orgId: auth.value.orgId,
      leadId,
      stepCount: parsedBody.stepCount,
    });
    if (!res.ok) {
      return resultToResponse(res);
    }
    sequencesCreated.push(res.value);
  }

  return resultToResponse(ok({ generatedCount: sequencesCreated.length, sequences: sequencesCreated }));
}
