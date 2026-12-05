import { CompetitorsWorkspace } from '@/components/features/competitors';
import { requireUser } from '@/lib/auth/session';
import {
  buildCompetitorLandscapeSummary,
  listCompetitorsForOrg,
  type CompetitorDetailItem,
} from '@/lib/competitors';

export const dynamic = 'force-dynamic';

export default async function CompetitorsPage() {
  const auth = await requireUser();
  let initialCompetitors: CompetitorDetailItem[] = [];
  let initialSummary = buildCompetitorLandscapeSummary([]);

  if (auth.ok) {
    const res = await listCompetitorsForOrg({ orgId: auth.value.orgId, includeDemo: false });
    if (res.ok) {
      initialCompetitors = res.value.competitors;
      initialSummary = res.value.summary;
    }
  }

  return (
    <CompetitorsWorkspace
      initialCompetitors={initialCompetitors}
      initialSummary={initialSummary}
    />
  );
}
