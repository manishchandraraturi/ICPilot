import Link from 'next/link';
import { Badge, Surface } from '@/components/glass';
import { SampleBadge, ScoreBar, TierPill } from '@/components/data';
import { PageHeader } from '@/components/shell';
import type { LeadDetailRecord } from '@/lib/discovery/leads-query';

export interface LeadDetailViewProps {
  lead: LeadDetailRecord;
}

export function LeadDetailView({ lead }: LeadDetailViewProps) {
  return (
    <div className="space-y-[var(--s-4)]">
      <div className="flex items-center justify-between gap-[var(--s-3)]">
        <PageHeader
          title={lead.companyName}
          contextLabel={lead.isDemo ? 'SAMPLE DATA' : undefined}
        />
        <Link
          href="/leads"
          className="rounded-[var(--r-pill)] border border-[var(--border)] px-3 py-1.5 text-[12px] text-[var(--ink-900)]"
        >
          Back to Leads
        </Link>
      </div>

      {lead.excluded ? (
        <Surface className="flex items-center gap-[var(--s-2)] p-[var(--s-3)]">
          <Badge>Excluded</Badge>
          <span className="text-[13px] text-[var(--ink-900)]">
            {lead.exclusionReason ?? 'Account excluded during discovery'}
          </span>
        </Surface>
      ) : null}

      <div className="grid gap-[var(--s-4)] lg:grid-cols-2">
        <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-medium text-[var(--ink-900)]">Account Overview</h2>
            <div className="flex items-center gap-[var(--s-2)]">
              <SampleBadge isDemo={lead.isDemo} />
              <TierPill
                tier={lead.tier === 'A' || lead.tier === 'B' || lead.tier === 'C' ? lead.tier : 'C'}
              />
              <Badge>{lead.stage}</Badge>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-[var(--s-2)] text-[13px]">
            <div>
              <dt className="text-[11px] text-[var(--ink-600)]">Domain</dt>
              <dd className="text-[var(--ink-900)]">{lead.companyDomain ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--ink-600)]">Industry</dt>
              <dd className="text-[var(--ink-900)]">{lead.industry ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--ink-600)]">Headquarters</dt>
              <dd className="text-[var(--ink-900)]">
                {lead.hqLocation ?? lead.hqCountry ?? 'Unknown'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--ink-600)]">Employees</dt>
              <dd className="text-[var(--ink-900)]">{lead.employeeCount ?? 'Unknown'}</dd>
            </div>
          </dl>

          {lead.companyDescription ? (
            <p className="text-[13px] text-[var(--ink-700)]">{lead.companyDescription}</p>
          ) : null}

          <div className="pt-1">
            <ScoreBar score={lead.compositeScore ?? 0} />
          </div>
        </Surface>

        <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
          <h2 className="text-[15px] font-medium text-[var(--ink-900)]">Role-Matched Buyer</h2>
          {lead.person ? (
            <div className="space-y-1 text-[13px]">
              <p className="font-medium text-[var(--ink-900)]">{lead.person.fullName}</p>
              <p className="text-[var(--ink-700)]">{lead.person.title ?? 'Title not specified'}</p>
              {lead.person.seniority ? (
                <Badge>{lead.person.seniority}</Badge>
              ) : null}
            </div>
          ) : (
            <p className="text-[13px] text-[var(--ink-600)]">
              No role-matched buyer identified yet.
            </p>
          )}
        </Surface>
      </div>

      <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
        <h2 className="text-[15px] font-medium text-[var(--ink-900)]">
          Verified Source Citations ({lead.citations.length})
        </h2>
        <div className="space-y-[var(--s-2)]">
          {lead.citations.map((c) => (
            <div
              key={c.id}
              className="rounded-[var(--r-md)] border border-[var(--border)] p-[var(--s-3)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge>verified ✓</Badge>
                  <Badge>{c.subject}</Badge>
                  {c.verificationMethod ? (
                    <span className="text-[11px] text-[var(--ink-600)]">{c.verificationMethod}</span>
                  ) : null}
                </div>
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[12px] text-[var(--ink-900)] underline"
                >
                  {c.url}
                </a>
              </div>
              <p className="mt-2 text-[13px] text-[var(--ink-900)]">{c.quote}</p>
            </div>
          ))}
        </div>
      </Surface>

      <div className="grid gap-[var(--s-4)] lg:grid-cols-2">
        <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
          <h2 className="text-[15px] font-medium text-[var(--ink-900)]">
            Signals ({lead.signals.length})
          </h2>
          {lead.signals.length === 0 ? (
            <p className="text-[13px] text-[var(--ink-600)]">No signals recorded.</p>
          ) : (
            <ul className="space-y-[var(--s-2)]">
              {lead.signals.map((s) => (
                <li
                  key={s.id}
                  className="rounded-[var(--r-md)] border border-[var(--border)] p-[var(--s-2)] text-[13px]"
                >
                  <div className="flex items-center gap-2">
                    <Badge>{s.type}</Badge>
                    <span className="font-medium text-[var(--ink-900)]">{s.title}</span>
                  </div>
                  {s.detail ? <p className="mt-1 text-[12px] text-[var(--ink-700)]">{s.detail}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Surface>

        <Surface className="space-y-[var(--s-3)] p-[var(--s-4)]">
          <h2 className="text-[15px] font-medium text-[var(--ink-900)]">Audit Timeline</h2>
          {lead.auditEntries.length === 0 ? (
            <p className="text-[13px] text-[var(--ink-600)]">No audit events recorded.</p>
          ) : (
            <ul className="space-y-[var(--s-2)] text-[12px]">
              {lead.auditEntries.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between rounded-[var(--r-md)] border border-[var(--border)] px-3 py-2"
                >
                  <span className="font-medium text-[var(--ink-900)]">
                    {a.action} ({a.actorType})
                  </span>
                  <span className="text-[var(--ink-600)]">{a.createdAt}</span>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      </div>
    </div>
  );
}
