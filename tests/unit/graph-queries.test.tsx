import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FounderProfileForm } from '@/components/features/settings/founder-profile-form';
import {
  findWarmPathsInProjection,
  runNamedGraphQuery,
  type OrgGraphProjection,
} from '@/lib/graph';

const emitSpy = vi.fn<(...args: unknown[]) => Promise<void>>(async () => {});
const meterSpy = vi.fn<(...args: unknown[]) => Promise<{ ok: true; value: { skipped: false } }>>(
  async () => ({ ok: true, value: { skipped: false } }),
);

vi.mock('@/lib/events', () => ({
  emitAgentEvent: (...args: unknown[]) => emitSpy(...args),
}));

vi.mock('@/lib/billing/meter', () => ({
  meter: (...args: unknown[]) => meterSpy(...args),
}));

describe('P9/9c named graph queries & founder profile UI (GRA-03)', () => {
  it('executes warm_paths with bound $orgId, emits graph event, and calls meter', async () => {
    const runner = vi.fn<
      (cypher: string, params: Record<string, unknown>) => Promise<Record<string, unknown>[]>
    >(async () => [{ person: 'Priya Nair', sharedName: 'Stripe' }]);
    const founderId = '11111111-1111-4111-8111-111111111111';
    const companyId = '22222222-2222-4222-8222-222222222222';

    const res = await runNamedGraphQuery({
      orgId: 'org-1',
      name: 'warm_paths',
      params: { founderId, companyId },
      runner,
    });

    expect(res.ok).toBe(true);
    expect(runner).toHaveBeenCalledTimes(1);
    const [, boundParams] = runner.mock.calls[0]!;
    expect(boundParams).toEqual({ founderId, companyId, orgId: 'org-1' });
    expect(emitSpy).toHaveBeenCalled();
    expect(meterSpy).toHaveBeenCalledWith('org-1', 'graph_queries_evaluated', 1, {
      queryName: 'warm_paths',
    });
  });

  it('NEGATIVE: rejects unknown/raw Cypher query names and invalid UUID params', async () => {
    const runner = vi.fn(async () => []);
    const badName = await runNamedGraphQuery({
      orgId: 'org-1',
      name: 'MATCH (n) RETURN n',
      params: {},
      runner,
    });
    expect(badName.ok).toBe(false);
    if (!badName.ok) expect(badName.error.code).toBe('VALIDATION');
    expect(runner).not.toHaveBeenCalled();

    const badParams = await runNamedGraphQuery({
      orgId: 'org-1',
      name: 'warm_paths',
      params: { founderId: 'not-a-uuid', companyId: 'not-a-uuid' },
      runner,
    });
    expect(badParams.ok).toBe(false);
    expect(runner).not.toHaveBeenCalled();
  });

  it('finds 2-hop warm paths via shared Company/School and returns [] when no overlap exists', () => {
    const projection: OrgGraphProjection = {
      orgId: 'org-1',
      products: [],
      companies: [
        { id: 'c-target', props: { id: 'c-target', name: 'Acme Cloud' } },
        { id: 'c-stripe', props: { id: 'c-stripe', name: 'Stripe' } },
        { id: 'c-other', props: { id: 'c-other', name: 'OtherCo' } },
      ],
      people: [
        { id: 'f-1', props: { id: 'f-1', full_name: 'Alex Founder', title: 'Founder' } },
        { id: 'p-1', props: { id: 'p-1', full_name: 'Priya Nair', title: 'VP Eng' } },
      ],
      competitors: [],
      signals: [],
      schools: [{ id: 's-mit', props: { id: 's-mit', name: 'MIT' } }],
      worksAt: [{ fromId: 'p-1', toId: 'c-target', props: {} }],
      previouslyEmployedAt: [
        { fromId: 'f-1', toId: 'c-stripe', props: {} },
        { fromId: 'p-1', toId: 'c-stripe', props: {} },
      ],
      studiedAt: [
        { fromId: 'f-1', toId: 's-mit', props: {} },
        { fromId: 'p-1', toId: 's-mit', props: {} },
      ],
      competesWith: [],
      matchedTo: [],
      hasSignal: [],
    };

    const matches = findWarmPathsInProjection(projection, {
      founderId: 'f-1',
      companyId: 'c-target',
    });
    expect(matches).toHaveLength(2);
    expect(matches[0]?.sharedType).toBe('Company');
    expect(matches[0]?.sharedName).toBe('Stripe');
    expect(matches[1]?.sharedType).toBe('School');
    expect(matches[1]?.sharedName).toBe('MIT');

    const noOverlap = findWarmPathsInProjection(projection, {
      founderId: 'f-1',
      companyId: 'c-other',
    });
    expect(noOverlap).toEqual([]);
  });

  it('renders FounderProfileForm with employer/school fields and Save button', () => {
    const html = renderToStaticMarkup(
      <FounderProfileForm
        initialProfile={{
          id: null,
          orgId: 'org-1',
          userId: 'u-1',
          fullName: 'Alex Founder',
          linkedinUrl: null,
          employers: [{ company: 'Stripe', title: 'Staff Eng', start_year: 2019, end_year: 2022 }],
          schools: [{ school: 'MIT', degree: 'BS CS', start_year: 2015, end_year: 2019 }],
          senderName: null,
          senderEmail: null,
          physicalAddress: null,
        }}
      />,
    );
    expect(html).toContain('Founder Profile');
    expect(html).toContain('Stripe');
    expect(html).toContain('MIT');
    expect(html).toContain('Save Founder Profile');
  });
});
