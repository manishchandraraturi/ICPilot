import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GraphWorkspace } from '@/components/features/graph';
import type { OrgGraphProjection } from '@/lib/graph';

const SAMPLE_PROJECTION: OrgGraphProjection = {
  orgId: 'org-1',
  products: [],
  companies: [{ id: 'c1', props: { name: 'Acme Corp', domain: 'acme.example' } }],
  people: [
    { id: 'p1', props: { full_name: 'Jane Doe', title: 'CTO' } },
    { id: 'f1', props: { full_name: 'Alex Founder' } },
  ],
  competitors: [],
  signals: [],
  schools: [],
  worksAt: [{ fromId: 'p1', toId: 'c1', props: {} }],
  previouslyEmployedAt: [],
  competesWith: [],
  matchedTo: [],
  hasSignal: [],
  studiedAt: [],
};

describe('GraphWorkspace', () => {
  it('renders Postgres Projection badge, node/edge counts, and named queries', () => {
    const html = renderToStaticMarkup(
      <GraphWorkspace
        projection={SAMPLE_PROJECTION}
        founderId="f1"
        neo4jConfigured={false}
        companies={[{ id: 'c1', name: 'Acme Corp' }]}
      />
    );

    expect(html).toContain('Postgres Projection');
    expect(html).toContain('3 nodes');
    expect(html).toContain('1 edges');
    expect(html).toContain('Saved Named Queries');
    expect(html).toContain('warm_paths');
    expect(html).toContain('Rebuild Graph');
  });

  it('shows Neo4j Connected badge when neo4jConfigured is true', () => {
    const html = renderToStaticMarkup(
      <GraphWorkspace
        projection={SAMPLE_PROJECTION}
        founderId="f1"
        neo4jConfigured={true}
        companies={[{ id: 'c1', name: 'Acme Corp' }]}
      />
    );

    expect(html).toContain('Neo4j Connected');
  });
});
