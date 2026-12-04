import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { intake, intakeMessages, products } from '@/lib/db/schema/intake-icp';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';
import {
  EMPTY_INTAKE_DATA,
  computeIntakeCompleteness,
  intakeDataSchema,
  type IntakeData,
} from './schema';

export interface IntakeRecord {
  productId: string;
  intakeId: string;
  orgId: string;
  isDemo: boolean;
  data: IntakeData;
  missingFields: string[];
  completeness: number;
  updatedAt: string;
}

function buildRecord(
  productRow: typeof products.$inferSelect,
  intakeRow: typeof intake.$inferSelect,
  data: IntakeData,
): IntakeRecord {
  const { missingFields, completeness } = computeIntakeCompleteness(data);
  return {
    productId: productRow.id,
    intakeId: intakeRow.id,
    orgId: intakeRow.orgId,
    isDemo: productRow.isDemo,
    data,
    missingFields,
    completeness,
    updatedAt: (intakeRow.updatedAt ?? new Date()).toISOString(),
  };
}

export async function getOrCreateActiveIntake(orgId: string): Promise<Result<IntakeRecord, AppError>> {
  const db = getDb();
  const existing = await db
    .select({ product: products, intake })
    .from(intake)
    .innerJoin(products, eq(intake.productId, products.id))
    .where(and(eq(intake.orgId, orgId), eq(products.isDemo, false)))
    .orderBy(desc(intake.updatedAt))
    .limit(1);

  if (existing[0]) {
    const parsed = intakeDataSchema.safeParse(existing[0].intake.data);
    const safeData = parsed.success ? parsed.data : EMPTY_INTAKE_DATA;
    return ok(buildRecord(existing[0].product, existing[0].intake, safeData));
  }

  return db.transaction(async (tx) => {
    const [productRow] = await tx
      .insert(products)
      .values({ orgId, name: 'Untitled Product', isDemo: false })
      .returning();

    if (!productRow) {
      return err(new AppError('INTERNAL', 'Failed to create product record'));
    }

    const { missingFields, completeness } = computeIntakeCompleteness(EMPTY_INTAKE_DATA);
    const [intakeRow] = await tx
      .insert(intake)
      .values({
        orgId,
        productId: productRow.id,
        data: EMPTY_INTAKE_DATA,
        missingFields,
        completeness: completeness.toFixed(2),
      })
      .returning();

    if (!intakeRow) {
      return err(new AppError('INTERNAL', 'Failed to create intake record'));
    }

    return ok(buildRecord(productRow, intakeRow, EMPTY_INTAKE_DATA));
  });
}

export async function saveIntakeForm(args: {
  orgId: string;
  productId?: string;
  data: IntakeData;
}): Promise<Result<IntakeRecord, AppError>> {
  const parsed = intakeDataSchema.safeParse(args.data);
  if (!parsed.success) {
    return err(
      new AppError('VALIDATION', 'Invalid intake data', {
        details: { issues: parsed.error.issues.map((i) => i.message) },
      }),
    );
  }

  const active = await getOrCreateActiveIntake(args.orgId);
  if (!active.ok) return active;

  const targetProductId = args.productId ?? active.value.productId;
  const { missingFields, completeness } = computeIntakeCompleteness(parsed.data);
  const db = getDb();

  return db.transaction(async (tx) => {
    const [updatedProduct] = await tx
      .update(products)
      .set({
        name: parsed.data.product_name ?? 'Untitled Product',
        oneLiner: parsed.data.one_liner,
      })
      .where(and(eq(products.id, targetProductId), eq(products.orgId, args.orgId)))
      .returning();

    if (!updatedProduct) {
      return err(new AppError('NOT_FOUND', 'Product not found for organization'));
    }

    const [updatedIntake] = await tx
      .update(intake)
      .set({
        data: parsed.data,
        missingFields,
        completeness: completeness.toFixed(2),
        updatedAt: new Date(),
      })
      .where(and(eq(intake.productId, targetProductId), eq(intake.orgId, args.orgId)))
      .returning();

    if (!updatedIntake) {
      return err(new AppError('NOT_FOUND', 'Intake record not found for product'));
    }

    return ok(buildRecord(updatedProduct, updatedIntake, parsed.data));
  });
}

export interface IntakeMessageRecord {
  id: string;
  orgId: string;
  intakeId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

function toMessageRecord(row: typeof intakeMessages.$inferSelect): IntakeMessageRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    intakeId: row.intakeId,
    role: row.role as 'user' | 'assistant' | 'system',
    content: row.content,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  };
}

export async function listIntakeMessages(
  orgId: string,
  intakeId: string,
): Promise<Result<IntakeMessageRecord[], AppError>> {
  const db = getDb();
  const rows = await db
    .select()
    .from(intakeMessages)
    .where(and(eq(intakeMessages.orgId, orgId), eq(intakeMessages.intakeId, intakeId)))
    .orderBy(asc(intakeMessages.createdAt));

  return ok(rows.map(toMessageRecord));
}

export async function appendIntakeMessage(args: {
  orgId: string;
  intakeId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
}): Promise<Result<IntakeMessageRecord, AppError>> {
  const db = getDb();
  const [row] = await db
    .insert(intakeMessages)
    .values({
      orgId: args.orgId,
      intakeId: args.intakeId,
      role: args.role,
      content: args.content,
    })
    .returning();

  if (!row) {
    return err(new AppError('INTERNAL', 'Failed to append intake message'));
  }
  return ok(toMessageRecord(row));
}
