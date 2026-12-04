import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LeadDetailView, LeadsWorkspace } from '@/components/features/leads';
import type { LeadDetailRecord, LeadListItem } from '@/lib/discovery/leads-query';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const verifiedLead: LeadListItem = {
  id: '11111111-1111-4111-8111-111111111111',
  companyId: '22222222-2222-4222-8222-222222222222',
  companyName: 'Northstar Pay Inc',
  companyDomain: 'northstarpay.example',
  industry: 'Software Publishers',
  hqCountry: 'United States',
  stage: 'matched',
  tier: 'A',
  fitScore: 88,
  intentScore: 82,
  compositeScore: 85,
  excluded: false,
  exclusionReason: null,
  isDemo: false,
  createdAt: '2026-12-04T00:00:00.000Z',
  person: {
    id: '33333333-3333-4333-8333-333333333333',
    fullName: 'Elena Vance',
    title: 'VP of Engineering',
    seniority: 'vp',
  },
  citations: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      subject: 'company',
      sourceId: '55555555-5555-4555-8555-555555555555',
      url: 'https://northstarpay.example/about',
      quote: 'Northstar Pay Inc is a US fintech software company with 180 employees.',
      verified: true,
      verificationMethod: 'exact_normalized',
      verifiedAt: '2026-12-04T00:00:00.000Z',
    },
  ],
  signalCount: 1,
};

const excludedLead: LeadListItem = {
  ...verifiedLead,
  id: '66666666-6666-4666-8666-666666666666',
  companyName: 'Frostbyte Systems Inc',
  companyDomain: 'frostbyte.example',
  excluded: true,
  exclusionReason: 'Negative signal: hiring freeze or layoffs detected',
};

describe('P7/7d Leads UI (DIS-03, DIS-04, DIS-05)', () => {
  it('renders verified leads, role-matched buyer, and hides excluded leads by default', () => {
    const html = renderToStaticMarkup(
      <LeadsWorkspace
        initialLeads={[verifiedLead, excludedLead]}
        approvedIcps={[{ id: '77777777-7777-4777-8777-777777777777', version: 1, productName: 'ICPilot' }]}
      />,
    );

    expect(html).toContain('Northstar Pay Inc');
    expect(html).toContain('Elena Vance');
    expect(html).toContain('VP of Engineering');
    expect(html).toContain('Show Excluded (1)');
    expect(html).not.toContain('Frostbyte Systems Inc');
  });

  it('renders honest empty state when no leads exist', () => {
    const html = renderToStaticMarkup(<LeadsWorkspace initialLeads={[]} approvedIcps={[]} />);
    expect(html).toContain('No verified leads yet');
    expect(html).toContain('Run Discovery');
  });

  it('renders LeadDetailView with verified citations and audit timeline', () => {
    const detail: LeadDetailRecord = {
      ...verifiedLead,
      icpVersionId: '77777777-7777-4777-8777-777777777777',
      ownerType: 'ai',
      companyDescription: 'B2B treasury & payments platform.',
      employeeCount: 180,
      hqLocation: 'Austin, TX',
      signals: [
        {
          id: '88888888-8888-4888-8888-888888888888',
          type: 'exec_hire',
          title: 'New VP of Engineering',
          detail: 'Appointed Elena Vance',
          quote: 'Northstar Pay Inc appointed Elena Vance as VP of Engineering.',
          createdAt: '2026-12-04T00:00:00.000Z',
        },
      ],
      pipelineEvents: [],
      auditEntries: [
        {
          id: '99999999-9999-4999-8999-999999999999',
          actorType: 'ai',
          action: 'lead_discovered',
          details: { company: 'Northstar Pay Inc' },
          createdAt: '2026-12-04T00:00:00.000Z',
        },
      ],
    };

    const html = renderToStaticMarkup(<LeadDetailView lead={detail} />);
    expect(html).toContain('Northstar Pay Inc');
    expect(html).toContain('verified ✓');
    expect(html).toContain('https://northstarpay.example/about');
    expect(html).toContain('lead_discovered (ai)');
  });
});
