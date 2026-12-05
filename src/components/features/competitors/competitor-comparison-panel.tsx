import { SampleBadge } from '@/components/data';
import { Badge, Surface } from '@/components/glass';
import type { CompetitorDetailItem } from '@/lib/competitors/query';

export interface CompetitorComparisonPanelProps {
  competitor: CompetitorDetailItem | null;
}

function ComparisonSection({
  title,
  emptyText,
  items,
}: {
  title: string;
  emptyText: string;
  items: Array<{ id: string; label: string; quote: string; url: string }>;
}) {
  return (
    <div className="space-y-[var(--s-2)]">
      <h3 className="text-[13px] font-medium text-[var(--ink-900)]">{title}</h3>
      {items.length === 0 ? (
        <p className="text-[12px] text-[var(--ink-600)]">{emptyText}</p>
      ) : (
        <ul className="space-y-[var(--s-2)]">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-[var(--r-md)] border border-[var(--border)] p-[var(--s-3)] text-[12px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--ink-900)]">{item.label}</span>
                {item.url === 'intake://product' ? (
                  <Badge>Product Intake</Badge>
                ) : item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-[var(--ink-700)] underline"
                  >
                    {item.url}
                  </a>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-[var(--ink-600)]">{item.quote}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CompetitorComparisonPanel({ competitor }: CompetitorComparisonPanelProps) {
  if (!competitor) {
    return (
      <Surface className="p-[var(--s-5)] text-center text-[13px] text-[var(--ink-600)]">
        Select a competitor card above to inspect verified positioning, pricing, and differentiators.
      </Surface>
    );
  }

  const valuePropItems = [
    ...competitor.valueProps.map((v, idx) => ({
      id: `vp-${idx}`,
      label: v.point,
      quote: v.quote,
      url: v.url,
    })),
    ...competitor.claims.map((c) => ({
      id: c.id,
      label: c.claim,
      quote: c.quote,
      url: c.url,
    })),
  ];

  const advantageItems = competitor.advantagesVsUs.map((a, idx) => ({
    id: `adv-${idx}`,
    label: a.point,
    quote: a.quote,
    url: a.url,
  }));

  const diffItems = competitor.differentiatorsOurs.map((d, idx) => ({
    id: `diff-${idx}`,
    label: d.point,
    quote: d.quote,
    url: d.url,
  }));

  return (
    <Surface className="space-y-[var(--s-4)] p-[var(--s-5)]">
      <div className="flex flex-wrap items-start justify-between gap-[var(--s-3)]">
        <div className="space-y-1">
          <div className="flex items-center gap-[var(--s-2)]">
            <h2 className="text-[18px] font-medium text-[var(--ink-900)]">{competitor.name}</h2>
            <Badge>{competitor.category}</Badge>
            <SampleBadge isDemo={competitor.isDemo} />
          </div>
          {competitor.domain ? (
            <p className="text-[12px] text-[var(--ink-600)]">{competitor.domain}</p>
          ) : null}
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--border)] px-3 py-2 text-right">
          <div className="text-[11px] uppercase tracking-wide text-[var(--ink-600)]">Pricing</div>
          <div className="text-[13px] font-medium text-[var(--ink-900)]">
            {competitor.pricing.isPublic ? competitor.pricing.priceText : 'Pricing not public'}
          </div>
          {competitor.pricing.isPublic && competitor.pricing.tierName ? (
            <div className="text-[11px] text-[var(--ink-600)]">{competitor.pricing.tierName}</div>
          ) : null}
        </div>
      </div>

      {competitor.positioning ? (
        <p className="text-[13px] text-[var(--ink-700)]">{competitor.positioning}</p>
      ) : null}

      <div className="grid gap-[var(--s-4)] lg:grid-cols-3">
        <ComparisonSection
          title="Competitor Value Propositions"
          emptyText="No verified value propositions cited yet."
          items={valuePropItems}
        />
        <ComparisonSection
          title="Their Advantages vs Us"
          emptyText="No verified competitor advantages cited."
          items={advantageItems}
        />
        <ComparisonSection
          title="Our Structural Differentiators"
          emptyText="No verified differentiators cited yet."
          items={diffItems}
        />
      </div>
    </Surface>
  );
}
