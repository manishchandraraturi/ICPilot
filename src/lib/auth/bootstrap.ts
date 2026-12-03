import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { creditWallet, founderProfile, orgMembers, organizations } from '@/lib/db/schema';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

/** Derives a human-readable workspace name from full name or email domain. */
export function deriveWorkspaceName(email?: string | null, fullName?: string | null): string {
  const trimmedName = fullName?.trim();
  if (trimmedName) {
    return `${trimmedName} Workspace`;
  }
  const atIndex = email?.indexOf('@') ?? -1;
  if (email && atIndex >= 0) {
    const domain = email.slice(atIndex + 1).trim();
    const label = domain.split('.')[0]?.trim();
    if (label) {
      return `${label.charAt(0).toUpperCase()}${label.slice(1)} Workspace`;
    }
  }
  return 'ICPilot Workspace';
}

export interface BootstrapOrgResult {
  orgId: string;
  role: string;
  created: boolean;
}

/** Ensures a signed-in user belongs to an organization, bootstrapping one on first login. */
export async function ensureUserOrg(input: {
  userId: string;
  email?: string | null;
  fullName?: string | null;
}): Promise<Result<BootstrapOrgResult>> {
  try {
    const db = getDb();
    const result = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ orgId: orgMembers.orgId, role: orgMembers.role })
        .from(orgMembers)
        .where(eq(orgMembers.userId, input.userId))
        .limit(1);

      if (existing[0]) {
        return { orgId: existing[0].orgId, role: existing[0].role, created: false };
      }

      const [org] = await tx
        .insert(organizations)
        .values({
          name: deriveWorkspaceName(input.email, input.fullName),
          dispatchMode: 'dry_run',
        })
        .returning({ id: organizations.id });

      if (!org) {
        throw new AppError('INTERNAL', 'Failed to create organization');
      }

      await tx.insert(orgMembers).values({
        orgId: org.id,
        userId: input.userId,
        role: 'admin',
      });

      await tx.insert(creditWallet).values({
        orgId: org.id,
        balance: '100.00',
      });

      await tx.insert(founderProfile).values({
        orgId: org.id,
        userId: input.userId,
        fullName: input.fullName ?? null,
        senderEmail: input.email ?? null,
      });

      return { orgId: org.id, role: 'admin', created: true };
    });

    return ok(result);
  } catch (caught) {
    if (caught instanceof AppError) {
      return err(caught);
    }
    return err(new AppError('INTERNAL', 'Failed to bootstrap user organization', { cause: caught }));
  }
}
