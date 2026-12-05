import { z } from 'zod';
import { AppError } from '@/lib/errors';
import { jsonError, resultToResponse } from '@/lib/http/api-response';
import { processEmailWebhookEvent, verifyEmailWebhookSignature } from '@/lib/messaging';

const WebhookEventSchema = z
  .object({
    orgId: z.string().uuid(),
    messageId: z.string().uuid().optional(),
    providerEventId: z.string().min(1),
    eventType: z.enum(['delivered', 'open', 'click', 'bounce', 'spam', 'unsubscribe', 'reply']),
    recipientEmail: z.string().email().optional(),
  })
  .strict();

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sigCheck = verifyEmailWebhookSignature({
    rawBody,
    signatureHeader: req.headers.get('x-icpilot-signature'),
    timestampHeader: req.headers.get('x-icpilot-timestamp'),
  });
  if (!sigCheck.ok) {
    return jsonError(sigCheck.error);
  }

  let parsedBody: z.infer<typeof WebhookEventSchema>;
  try {
    const parsed = WebhookEventSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) {
      return jsonError(new AppError('VALIDATION', 'Invalid webhook payload'));
    }
    parsedBody = parsed.data;
  } catch {
    return jsonError(new AppError('VALIDATION', 'Invalid JSON webhook body'));
  }

  const res = await processEmailWebhookEvent(parsedBody);
  return resultToResponse(res);
}
