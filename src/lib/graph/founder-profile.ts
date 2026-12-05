import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { founderProfile } from '@/lib/db/schema';
import type { AppError } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import { logger } from '@/lib/logger';
import { ok, type Result } from '@/lib/result';
import { isNeo4jConfigured } from './neo4j';
import {
  upsertCompanyNode,
  upsertPersonNode,
  upsertSchoolNode,
  writePreviouslyEmployedAtEdge,
  writeStudiedAtEdge,
} from './writers';

export const founderEmployerSchema = z
  .object({
    company: z.string().trim().min(1).max(160),
    title: z.string().trim().max(160).nullable().default(null),
    start_year: z.number().int().min(1950).max(2100).nullable().default(null),
    end_year: z.number().int().min(1950).max(2100).nullable().default(null),
  })
  .strict();

export const founderSchoolSchema = z
  .object({
    school: z.string().trim().min(1).max(160),
    degree: z.string().trim().max(160).nullable().default(null),
    start_year: z.number().int().min(1950).max(2100).nullable().default(null),
    end_year: z.number().int().min(1950).max(2100).nullable().default(null),
  })
  .strict();

export const founderProfileInputSchema = z
  .object({
    fullName: z.string().trim().max(160).nullable().default(null),
    linkedinUrl: z
      .string()
      .trim()
      .url()
      .nullable()
      .or(z.literal(''))
      .transform((v) => (v === '' ? null : v))
      .default(null),
    employers: z.array(founderEmployerSchema).max(20).default([]),
    schools: z.array(founderSchoolSchema).max(20).default([]),
    senderName: z.string().trim().max(160).nullable().default(null),
    senderEmail: z
      .string()
      .trim()
      .email()
      .nullable()
      .or(z.literal(''))
      .transform((v) => (v === '' ? null : v))
      .default(null),
    physicalAddress: z.string().trim().max(300).nullable().default(null),
  })
  .strict();

export type FounderProfileInput = z.infer<typeof founderProfileInputSchema>;

export interface FounderProfileRecord extends FounderProfileInput {
  id: string | null;
  orgId: string;
  userId: string;
}

export async function getFounderProfile(
  orgId: string,
  userId: string,
): Promise<Result<FounderProfileRecord, AppError>> {
  const [row] = await getDb()
    .select()
    .from(founderProfile)
    .where(and(eq(founderProfile.orgId, orgId), eq(founderProfile.userId, userId)))
    .limit(1);

  if (!row) {
    return ok({
      id: null,
      orgId,
      userId,
      fullName: null,
      linkedinUrl: null,
      employers: [],
      schools: [],
      senderName: null,
      senderEmail: null,
      physicalAddress: null,
    });
  }

  return ok({
    id: row.id,
    orgId: row.orgId,
    userId: row.userId,
    fullName: row.fullName,
    linkedinUrl: row.linkedinUrl,
    employers: Array.isArray(row.employers)
      ? (row.employers as FounderProfileInput['employers'])
      : [],
    schools: Array.isArray(row.schools) ? (row.schools as FounderProfileInput['schools']) : [],
    senderName: row.senderName,
    senderEmail: row.senderEmail,
    physicalAddress: row.physicalAddress,
  });
}

async function syncFounderProfileToGraph(record: FounderProfileRecord): Promise<void> {
  if (!isNeo4jConfigured() || !record.id) return;
  try {
    const founderId = `founder:${record.id}`;
    await upsertPersonNode({
      id: founderId,
      orgId: record.orgId,
      name: record.fullName ?? 'Founder',
      title: 'Founder',
      linkedinUrl: record.linkedinUrl,
      isFounder: true,
    });

    for (const emp of record.employers) {
      const compId = `employer:${record.orgId}:${emp.company.toLowerCase().replace(/\s+/g, '_')}`;
      await upsertCompanyNode({ id: compId, orgId: record.orgId, name: emp.company });
      await writePreviouslyEmployedAtEdge({
        orgId: record.orgId,
        personId: founderId,
        companyId: compId,
        title: emp.title,
        startYear: emp.start_year,
        endYear: emp.end_year,
      });
    }

    for (const sch of record.schools) {
      const schId = `school:${record.orgId}:${sch.school.toLowerCase().replace(/\s+/g, '_')}`;
      await upsertSchoolNode({ id: schId, orgId: record.orgId, name: sch.school });
      await writeStudiedAtEdge({
        orgId: record.orgId,
        personId: founderId,
        schoolId: schId,
        degree: sch.degree,
        startYear: sch.start_year,
        endYear: sch.end_year,
      });
    }
  } catch (error) {
    logger.warn({ orgId: record.orgId, err: String(error) }, 'best-effort founder graph sync failed');
  }
}

export async function saveFounderProfile(
  orgId: string,
  userId: string,
  input: FounderProfileInput,
): Promise<Result<FounderProfileRecord, AppError>> {
  const db = getDb();
  const [existing] = await db
    .select({ id: founderProfile.id })
    .from(founderProfile)
    .where(and(eq(founderProfile.orgId, orgId), eq(founderProfile.userId, userId)))
    .limit(1);

  let id: string;
  if (existing) {
    await db
      .update(founderProfile)
      .set({
        fullName: input.fullName,
        linkedinUrl: input.linkedinUrl,
        employers: input.employers,
        schools: input.schools,
        senderName: input.senderName,
        senderEmail: input.senderEmail,
        physicalAddress: input.physicalAddress,
      })
      .where(eq(founderProfile.id, existing.id));
    id = existing.id;
  } else {
    const [inserted] = await db
      .insert(founderProfile)
      .values({
        orgId,
        userId,
        fullName: input.fullName,
        linkedinUrl: input.linkedinUrl,
        employers: input.employers,
        schools: input.schools,
        senderName: input.senderName,
        senderEmail: input.senderEmail,
        physicalAddress: input.physicalAddress,
      })
      .returning({ id: founderProfile.id });
    if (!inserted) throw new Error('Failed to insert founder_profile');
    id = inserted.id;
  }

  const record: FounderProfileRecord = { id, orgId, userId, ...input };

  await emitAgentEvent({
    orgId,
    type: 'reason',
    message: `Updated founder profile (${input.employers.length} employer(s), ${input.schools.length} school(s))`,
    data: { founderProfileId: id },
  });

  await syncFounderProfileToGraph(record);
  return ok(record);
}
