import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Badge, Callout, Chip, CircleButton, NavyPill, Surface } from '@/components/glass';

describe('glass primitives', () => {
  it('renders Surface variants with glass utility classes', () => {
    const cardHtml = renderToStaticMarkup(<Surface>Card</Surface>);
    const tileHtml = renderToStaticMarkup(<Surface variant="tile">Tile</Surface>);
    const solidHtml = renderToStaticMarkup(<Surface variant="solid">Solid</Surface>);

    expect(cardHtml).toContain('class="glass');
    expect(tileHtml).toContain('class="glass-tile');
    expect(solidHtml).toContain('class="glass-solid');
  });

  it('renders Chip with glass-chip or glass-solid when active', () => {
    const inactiveHtml = renderToStaticMarkup(<Chip>Industry</Chip>);
    const activeHtml = renderToStaticMarkup(<Chip active>Tier</Chip>);

    expect(inactiveHtml).toContain('glass-chip');
    expect(activeHtml).toContain('glass-solid');
  });

  it('renders CircleButton with required aria-label and glass-chip', () => {
    const html = renderToStaticMarkup(
      <CircleButton label="Refresh data" size="lg">
        <span>R</span>
      </CircleButton>,
    );

    expect(html).toContain('aria-label="Refresh data"');
    expect(html).toContain('glass-chip');
  });

  it('renders NavyPill with aria-busy and disabled when loading', () => {
    const html = renderToStaticMarkup(<NavyPill loading>Saving</NavyPill>);

    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
  });

  it('renders Badge with tnum and Callout with optional close button', () => {
    const badgeHtml = renderToStaticMarkup(<Badge>15+</Badge>);
    const calloutWithClose = renderToStaticMarkup(
      <Callout metric="+24%" caption="Leads contacted vs 7 days ago" onClose={() => undefined} />,
    );
    const calloutNoClose = renderToStaticMarkup(
      <Callout metric="+0.8%" caption="Outreach sent per 1 min" />,
    );

    expect(badgeHtml).toContain('tnum');
    expect(calloutWithClose).toContain('aria-label="Close callout"');
    expect(calloutNoClose).not.toContain('aria-label="Close callout"');
  });
});
