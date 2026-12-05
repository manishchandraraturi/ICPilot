import { and, desc, eq } from 'drizzle-orm';
import { Surface } from '@/components/glass';
import { EnrichmentWorkspace, type EnrichmentLeadRow } from '@/components/features/enrichment';
import { requireUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { companies, leads, people } from '@/lib/db/schema';
import { getEnrichmentProviderStatuses, type EnrichmentStatus } from '@/lib/enrichment';

export const dynamic = 'force-dynamic';

export default async function EnrichmentPage() {
  const auth = await requireUser();
  const providerStatuses = getEnrichmentProviderStatuses();

  if (!auth.ok) {
    return (
      <div className="p-6">
        <Surface className="p-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Please sign in to enrich leads.
          </p>
        </Surface>
      </div>
    );
  }

  const db = getDb();
  const rows = await db
    .select({
      leadId: leads.id,
      companyName: companies.name,
      personName: people.fullName,
    })
    .from(leads)
    .innerJoin(companies, eq(leads.companyId, companies.id))
    .leftJoin(people, eq(people.companyId, companies.id))
    .where(and(eq(leads.orgId, auth.value.orgId), eq(leads.isDemo, false), eq(leads.excluded, false)))
    .orderBy(desc(leads.createdAt))
    .limit(50);

  const leadRows: EnrichmentLeadRow[] = rows.map((r) => ({
    leadId: r.leadId,
    companyName: r.companyName,
    personName: r.personName,
    email: null,
    emailStatus: 'not_found' as EnrichmentStatus,
    confidence: null,
    mxValid: null,
  }));

  return (
    <div className="p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-light text-[var(--text-primary)]">Enrichment</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Multi-provider waterfall enrichment with MX validation.
        </p>
      </header>
      <EnrichmentWorkspace providerStatuses={providerStatuses} leads={leadRows} />
    </div>
  );
}
