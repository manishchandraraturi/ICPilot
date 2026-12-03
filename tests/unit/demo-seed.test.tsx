import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SampleBadge, SampleDataToggle } from '@/components/data';
import {
  filterAnalyticsLeads,
  loadAndValidateDemoSeed,
  validateDemoSeedData,
} from '@/lib/demo/seed-loader';

describe('demo seed validation and analytics isolation', () => {
  it('validates all db/seed/demo/*.json fixtures with .example domains and verbatim quotes', () => {
    const seed = loadAndValidateDemoSeed();
    expect(seed.sources.length).toBeGreaterThanOrEqual(6);
    expect(seed.leads.length).toBe(4);
    expect(seed.competitors.length).toBe(3);

    for (const entry of seed.leads) {
      expect(entry.company.domain.endsWith('.example')).toBe(true);
      expect(entry.citation.quote.length).toBeGreaterThanOrEqual(8);
      expect(entry.citation.quote.length).toBeLessThanOrEqual(400);
    }
  });

  it('rejects non-.example domains (negative test 1)', () => {
    const seed = loadAndValidateDemoSeed();
    const badWorkspace = {
      ...seed.workspace,
      product: { ...seed.workspace.product, domain: 'acmecorp.com' },
    };

    expect(() =>
      validateDemoSeedData({
        workspace: badWorkspace,
        sources: seed.sources,
        leads: seed.leads,
        competitors: seed.competitors,
      }),
    ).toThrow(/\.example/);
  });

  it('rejects mismatched citation quotes not present in source text (negative test 2)', () => {
    const seed = loadAndValidateDemoSeed();
    const badLeads = seed.leads.map((entry, idx) =>
      idx === 0
        ? {
            ...entry,
            citation: {
              ...entry.citation,
              quote: 'Invented quote that does not exist in fixture source text.',
            },
          }
        : entry,
    );

    expect(() =>
      validateDemoSeedData({
        workspace: seed.workspace,
        sources: seed.sources,
        leads: badLeads,
        competitors: seed.competitors,
      }),
    ).toThrow(/verbatim/);
  });

  it('excludes isDemo rows from analytics by default unless toggled on (negative test 3)', () => {
    const mixed = [
      { id: 'real-1', isDemo: false },
      { id: 'demo-1', isDemo: true },
      { id: 'demo-2', isDemo: true },
    ];

    expect(filterAnalyticsLeads(mixed, false)).toEqual([{ id: 'real-1', isDemo: false }]);
    expect(filterAnalyticsLeads(mixed, true)).toHaveLength(3);
  });

  it('renders SampleBadge and SampleDataToggle accurately', () => {
    expect(renderToStaticMarkup(<SampleBadge isDemo />)).toContain('SAMPLE');
    expect(renderToStaticMarkup(<SampleBadge isDemo={false} />)).toBe('');

    const toggleHtml = renderToStaticMarkup(
      <SampleDataToggle checked onChange={() => undefined} demoCount={4} />,
    );
    expect(toggleHtml).toContain('role="switch"');
    expect(toggleHtml).toContain('aria-checked="true"');
    expect(toggleHtml).toContain('Include sample data');
    expect(toggleHtml).toContain('>4<');
  });
});
