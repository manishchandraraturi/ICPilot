import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const scaffoldPayloadSchema = z
  .object({
    app: z.string().min(1),
    phase: z.literal('P0'),
  })
  .strict();

describe('P0 scaffold Zod strict validation', () => {
  it('accepts a valid strict payload', () => {
    const parsed = scaffoldPayloadSchema.safeParse({
      app: 'ICPilot',
      phase: 'P0',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({ app: 'ICPilot', phase: 'P0' });
    }
  });

  it('rejects a payload with an unexpected extra key', () => {
    const parsed = scaffoldPayloadSchema.safeParse({
      app: 'ICPilot',
      phase: 'P0',
      unexpectedKey: 'should-fail',
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.code === 'unrecognized_keys')).toBe(true);
    }
  });
});
