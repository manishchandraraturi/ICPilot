import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AgentDrawer, AppShell, Dock, PageHeader, Sidebar, TopNav } from '@/components/shell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({
    back: vi.fn(),
    push: vi.fn(),
  }),
}));

describe('app shell components', () => {
  it('renders TopNav with ICPilot brand, primary tabs, and utility buttons', () => {
    const html = renderToStaticMarkup(<TopNav activePath="/" />);

    expect(html).toContain('ICPilot');
    expect(html).toContain('Project');
    expect(html).toContain('Leads');
    expect(html).toContain('Outreach');
    expect(html).toContain('Analytics');
    expect(html).toContain('Share');
    expect(html).toContain('Help');
  });

  it('renders Sidebar with required landmarks, tree groups, and disabled Sun button (negative tests)', () => {
    const html = renderToStaticMarkup(<Sidebar activePath="/icp" />);

    expect(html).toContain('Search components…');
    expect(html).toContain('Home');
    expect(html).toContain('Dashboard');
    expect(html).toContain('Setup');
    expect(html).toContain('Discover');
    expect(html).toContain('Engage');
    expect(html).toContain('Insights');
    expect(html).toContain('Product Intake');
    expect(html).toContain('ICP &amp; Expansion');
    expect(html).toContain('Outreach Queue');
    expect(html).toContain('Saved views');
    expect(html).toContain('Provide feedback');

    // Negative test 1: Sun theme button must be disabled with honest "Coming in P20" tooltip
    expect(html).toMatch(
      /<button[^>]*aria-label="Theme toggle"[^>]*title="Coming in P20"[^>]*disabled=""/,
    );

    // Negative test 2: Default zero counts must not render fake badges or notification red dot
    expect(html).not.toContain('Pending approval notifications');
    expect(html).not.toContain('15+');
  });

  it('renders PageHeader with back button, title, filter input, Refresh, and context pill', () => {
    const html = renderToStaticMarkup(
      <PageHeader title="Visitors Insights" contextLabel="SAMPLE DATA" onRefresh={() => undefined} />,
    );

    expect(html).toContain('aria-label="Go back"');
    expect(html).toContain('Visitors Insights');
    expect(html).toContain('Drop a filter here (or any component)');
    expect(html).toContain('Refresh');
    expect(html).toContain('SAMPLE DATA');
  });

  it('renders Dock with 4 view buttons and aria-pressed state', () => {
    const html = renderToStaticMarkup(<Dock activeView="table" onChange={() => undefined} />);

    expect(html).toContain('aria-label="Cards view"');
    expect(html).toContain('aria-label="Board view"');
    expect(html).toContain('aria-label="Table view"');
    expect(html).toContain('aria-label="Chart view"');
    expect(html).toMatch(/aria-label="Table view"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/aria-label="Cards view"[^>]*aria-pressed="false"/);
  });

  it('renders AgentDrawer in collapsed and expanded states with honest empty state', () => {
    const collapsedHtml = renderToStaticMarkup(<AgentDrawer open={false} onToggle={() => undefined} />);
    const expandedHtml = renderToStaticMarkup(<AgentDrawer open onToggle={() => undefined} />);

    expect(collapsedHtml).toContain('aria-label="Open Agent Thinking drawer"');
    expect(collapsedHtml).not.toContain('Agent streaming active');
    expect(expandedHtml).toContain('Agent Thinking');
    expect(expandedHtml).toContain('No agent events yet.');
  });

  it('renders AppShell wrapping children cleanly', () => {
    const html = renderToStaticMarkup(
      <AppShell title="Home">
        <div>Shell child</div>
      </AppShell>,
    );

    expect(html).toContain('Shell child');
    expect(html).toContain('Best viewed on desktop');
  });
});
