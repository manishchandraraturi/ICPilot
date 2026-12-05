import { Surface } from '@/components/glass';
import { GraphWorkspace } from '@/components/features/graph';
import { GraphReasoningCards } from '@/components/features/signals';
import { requireUser } from '@/lib/auth/session';
import {
  getFounderProfile,
  isNeo4jConfigured,
  loadOrgGraphProjectionFromPostgres,
  type GraphNodeRow,
} from '@/lib/graph';
import { evaluateGraphReasoningForOrg } from '@/lib/signals';

export const dynamic = 'force-dynamic';

export default async function GraphPage() {
  const auth = await requireUser();
  if (!auth.ok) {
    return (
      <div className="p-6">
        <Surface className="p-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Please sign in to explore the knowledge graph.
          </p>
        </Surface>
      </div>
    );
  }

  const [projectionRes, founderRes, reasoningRes] = await Promise.all([
    loadOrgGraphProjectionFromPostgres(auth.value.orgId),
    getFounderProfile(auth.value.orgId, auth.value.userId),
    evaluateGraphReasoningForOrg(auth.value.orgId),
  ]);

  if (!projectionRes.ok) {
    return (
      <div className="p-6 space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-light text-[var(--text-primary)]">Knowledge Graph</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Explore companies, people, signals, and warm intro paths.
          </p>
        </header>
        <Surface className="p-6">
          <p className="text-sm text-[var(--text-danger)]">
            Unable to load graph projection: {projectionRes.error.message}
          </p>
        </Surface>
      </div>
    );
  }

  const projection = projectionRes.value;
  const companies = projection.companies.map((n: GraphNodeRow) => ({
    id: n.id,
    name: String(n.props.name ?? n.id),
  }));

  const founderId = founderRes.ok ? founderRes.value?.id ?? null : null;

  return (
    <div className="p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-light text-[var(--text-primary)]">Knowledge Graph</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Explore companies, people, signals, and warm intro paths.
        </p>
      </header>
      <GraphWorkspace
        projection={projection}
        founderId={founderId}
        neo4jConfigured={isNeo4jConfigured()}
        companies={companies}
      />
      {reasoningRes.ok ? (
        <GraphReasoningCards
          jobReqEvaluations={reasoningRes.value.jobReqEvaluations}
          displacementOpportunities={reasoningRes.value.displacementOpportunities}
        />
      ) : null}
    </div>
  );
}
