import http from 'node:http';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import {
  agentEvents,
  auditLog,
  companies,
  icpVersions,
  leadCitations,
  leads,
  organizations,
  people,
  pipelineEvents,
  products,
} from '@/lib/db/schema';
import {
  DISCOVERY_JOB_TYPE,
  createDiscoveryStepHandler,
} from '@/lib/discovery';
import { createJob, registerJobHandler, runJobStep } from '@/lib/jobs';
import type { LlmClient } from '@/lib/llm/types';
import { ok } from '@/lib/result';
import { createScraper } from '@/lib/scrape';
import type { SearchProvider } from '@/lib/search';

function make768Embedding(seed: number): number[] {
  const vec = new Array<number>(768).fill(0);
  vec[seed % 768] = 1;
  return vec;
}

describe('P7/7c discovery pipeline integration (live Postgres)', () => {
  let webServer: http.Server;
  let webBaseUrl = '';
  let orgId = '';

  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:54329/icpilot_test';
    webServer = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (req.url === '/robots.txt') {
        res.setHeader('Content-Type', 'text/plain');
        res.end('User-agent: *\nAllow: /\n');
        return;
      }
      if (req.url === '/page-valid') {
        res.end(
          '<html><body><article><h1>Northstar Pay Inc</h1><p>Northstar Pay Inc (northstarpay.example) is a US fintech software company with 180 employees based in Austin, United States. Northstar Pay Inc appointed Elena Vance as VP of Engineering to lead cloud infrastructure.</p></article></body></html>',
        );
        return;
      }
      if (req.url === '/page-freeze') {
        res.end(
          '<html><body><article><h1>Frostbyte Systems Inc</h1><p>Frostbyte Systems Inc (frostbyte.example) is a US software company with 220 employees in Boston, United States that announced a company-wide hiring freeze and layoffs last month.</p></article></body></html>',
        );
        return;
      }
      res.end(
        '<html><body><article><h1>Unrelated Logistics</h1><p>Local freight warehouse operations in Ohio.</p></article></body></html>',
      );
    });

    await new Promise<void>((resolve) => {
      webServer.listen(0, '127.0.0.1', () => {
        const addr = webServer.address();
        if (addr && typeof addr === 'object') {
          webBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => webServer.close(() => resolve()));
  });

  it('persists verified leads + buyers, marks negative-signal leads excluded, and rejects hallucinated quotes', async () => {
    const db = getDb();
    const [org] = await db
      .insert(organizations)
      .values({ name: 'P7c Discovery Org' })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to insert org');
    orgId = org.id;

    const [product] = await db
      .insert(products)
      .values({ orgId, name: 'CloudPay API' })
      .returning({ id: products.id });
    if (!product) throw new Error('Failed to insert product');

    const [icp] = await db
      .insert(icpVersions)
      .values({
        orgId,
        productId: product.id,
        version: 1,
        status: 'approved',
        approvedAt: new Date(),
        fields: {
          industries: [
            {
              value: { name: 'Software Publishers', naics_code: '513210', sic_code: '7372' },
              confidence: 0.9,
              rationale: 'Core SaaS',
              evidence: [],
            },
          ],
          headcount_tiers: [
            {
              value: { label: 'Growth', min_employees: 50, max_employees: 1000 },
              confidence: 0.9,
              rationale: 'Target size',
              evidence: [],
            },
          ],
          revenue_bands: [
            {
              value: { label: 'Series B', min_arr_usd: 5_000_000, max_arr_usd: 50_000_000 },
              confidence: 0.85,
              rationale: 'ARR fit',
              evidence: [],
            },
          ],
          personas: [
            {
              value: {
                role_label: 'VP Engineering',
                titles: ['VP Engineering', 'VP of Engineering'],
                seniority: 'vp',
              },
              confidence: 0.95,
              rationale: 'Primary buyer',
              evidence: [],
            },
          ],
          trigger_events: [
            {
              value: { type: 'exec_hire', description: 'New engineering leadership', weight: 0.8 },
              confidence: 0.8,
              rationale: 'Buying signal',
              evidence: [],
            },
          ],
          geography: [
            {
              value: { region: 'North America', countries: ['United States'] },
              confidence: 0.95,
              rationale: 'US focus',
              evidence: [],
            },
          ],
        },
      })
      .returning({ id: icpVersions.id });
    if (!icp) throw new Error('Failed to insert icp');

    const mockSearchProvider: SearchProvider = {
      name: 'tavily',
      async search() {
        return ok([
          { url: `${webBaseUrl}/page-valid`, title: 'Northstar Pay Inc', snippet: 'US fintech', score: 0.95 },
          { url: `${webBaseUrl}/page-freeze`, title: 'Frostbyte Systems Inc', snippet: 'Hiring freeze', score: 0.9 },
          { url: `${webBaseUrl}/page-hallucinated`, title: 'Logistics', snippet: 'Warehouse', score: 0.7 },
        ]);
      },
    };

    const mockLlmClient: LlmClient = {
      async generateObject(req) {
        if (
          req.prompt.toLowerCase().includes('quer') ||
          (req.system ?? '').toLowerCase().includes('quer')
        ) {
          return ok({
            queries: [
              {
                query: 'US fintech software VP Engineering',
                rationale: 'Target ICP accounts',
                target_segment: 'core_icp',
              },
            ],
          }) as never;
        }
        return ok({
          candidates: [
                {
                  company: 'Northstar Pay Inc',
                  domain: 'northstarpay.example',
                  industry: 'Software Publishers',
                  naics: '513210',
                  employee_count: 180,
                  hq_location: 'Austin, TX',
                  hq_country: 'United States',
                  description: 'US fintech software company',
                  company_source_url: `${webBaseUrl}/page-valid`,
                  company_quote:
                    'Northstar Pay Inc (northstarpay.example) is a US fintech software company with 180 employees based in Austin, United States.',
                  person: {
                    full_name: 'Elena Vance',
                    title: 'VP of Engineering',
                    seniority: 'vp',
                    linkedin_url: null,
                    person_source_url: `${webBaseUrl}/page-valid`,
                    person_quote:
                      'Northstar Pay Inc appointed Elena Vance as VP of Engineering to lead cloud infrastructure.',
                  },
                  signal: null,
                },
                {
                  company: 'Frostbyte Systems Inc',
                  domain: 'frostbyte.example',
                  industry: 'Software Publishers',
                  naics: '513210',
                  employee_count: 220,
                  hq_location: 'Boston, MA',
                  hq_country: 'United States',
                  description: 'US software company',
                  company_source_url: `${webBaseUrl}/page-freeze`,
                  company_quote:
                    'Frostbyte Systems Inc (frostbyte.example) is a US software company with 220 employees in Boston, United States that announced a company-wide hiring freeze and layoffs last month.',
                  person: null,
                  signal: {
                    type: 'hiring_freeze',
                    title: 'Hiring freeze and layoffs',
                    detail: 'Company-wide hiring freeze',
                    signal_source_url: `${webBaseUrl}/page-freeze`,
                    signal_quote:
                      'Frostbyte Systems Inc (frostbyte.example) is a US software company with 220 employees in Boston, United States that announced a company-wide hiring freeze and layoffs last month.',
                  },
                },
                {
                  company: 'Fake Logistics Corp',
                  domain: 'fakelogistics.example',
                  industry: 'Logistics',
                  naics: '484110',
                  employee_count: 300,
                  hq_location: 'Columbus, OH',
                  hq_country: 'United States',
                  description: 'Fabricated quote test',
                  company_source_url: `${webBaseUrl}/page-hallucinated`,
                  company_quote: 'Fake Logistics Corp raised $50M Series B for autonomous trucking.',
                  person: null,
                  signal: null,
                },
          ],
        }) as never;
      },
      async generateText() {
        return ok('');
      },
      async embed() {
        return ok(make768Embedding(1));
      },
    };

    const scraper = createScraper({ allowUnsafeLoopbackForTest: true, domainDelayMs: 0 });
    registerJobHandler(
      DISCOVERY_JOB_TYPE,
      createDiscoveryStepHandler({
        llmClient: mockLlmClient,
        scraper,
        searchProviders: [mockSearchProvider],
      }),
    );

    const created = await createJob({
      orgId,
      type: DISCOVERY_JOB_TYPE,
      params: { icpVersionId: icp.id, budget: { maxQueries: 2, maxPages: 5, maxCandidates: 10 } },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let done = false;
    let steps = 0;
    while (!done && steps < 5) {
      steps += 1;
      const stepRes = await runJobStep({ orgId, jobId: created.value.id });
      expect(stepRes.ok).toBe(true);
      if (!stepRes.ok) break;
      done = stepRes.value.done;
    }
    expect(done).toBe(true);

    const orgLeads = await db.select().from(leads).where(eq(leads.orgId, orgId));
    expect(orgLeads).toHaveLength(2);

    const orgCompanies = await db.select().from(companies).where(eq(companies.orgId, orgId));
    const northstarCompany = orgCompanies.find((c) => c.name === 'Northstar Pay Inc');
    const frostbyteCompany = orgCompanies.find((c) => c.name === 'Frostbyte Systems Inc');
    expect(northstarCompany).toBeDefined();
    expect(frostbyteCompany).toBeDefined();
    expect(orgCompanies.find((c) => c.name === 'Fake Logistics Corp')).toBeUndefined();

    const northstarLead = orgLeads.find((l) => l.companyId === northstarCompany?.id);
    expect(northstarLead?.stage).toBe('matched');
    expect(northstarLead?.excluded).toBe(false);
    expect(northstarLead?.ownerType).toBe('ai');
    expect(northstarLead?.primaryPersonId).toBeTruthy();

    const [elena] = await db
      .select()
      .from(people)
      .where(eq(people.id, northstarLead!.primaryPersonId!));
    expect(elena?.fullName).toBe('Elena Vance');
    expect(elena?.title).toBe('VP of Engineering');

    const northstarCitations = await db
      .select()
      .from(leadCitations)
      .where(eq(leadCitations.leadId, northstarLead!.id));
    expect(northstarCitations.length).toBeGreaterThanOrEqual(1);
    expect(northstarCitations.every((c) => c.verified)).toBe(true);

    const frostbyteLead = orgLeads.find((l) => l.companyId === frostbyteCompany?.id);
    expect(frostbyteLead?.excluded).toBe(true);
    expect(frostbyteLead?.exclusionReason?.toLowerCase()).toContain('hiring freeze');

    const pEvents = await db.select().from(pipelineEvents).where(eq(pipelineEvents.orgId, orgId));
    expect(pEvents.some((e) => e.toStage === 'matched' && e.actorType === 'ai')).toBe(true);

    const aLogs = await db.select().from(auditLog).where(eq(auditLog.orgId, orgId));
    expect(aLogs.some((a) => a.action === 'lead_discovered')).toBe(true);

    const events = await db.select().from(agentEvents).where(eq(agentEvents.orgId, orgId));
    expect(events.some((e) => e.type === 'cite_reject')).toBe(true);
  });
});
