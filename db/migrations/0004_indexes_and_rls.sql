-- ===== Indexes (schema.md §3) =====
create index if not exists idx_leads_org_stage on leads (org_id, stage);
create index if not exists idx_leads_org_tier_score on leads (org_id, tier, composite_score desc);
create index if not exists idx_lead_citations_lead on lead_citations (lead_id);
create index if not exists idx_signals_company_detected on signals (company_id, detected_at desc);
create index if not exists idx_outreach_messages_org_status on outreach_messages (org_id, status);
create index if not exists idx_pipeline_events_lead_created on pipeline_events (lead_id, created_at);
create index if not exists idx_audit_log_org_ts on audit_log (org_id, ts desc);
create index if not exists idx_usage_events_org_synced on usage_events (org_id, synced);
create index if not exists idx_agent_events_org_run_id on agent_events (org_id, run_id, id);

-- ===== Local Postgres auth.uid() compatibility guard =====
do $$
begin
  if to_regprocedure('auth.uid()') is null then
    create schema if not exists auth;
    create function auth.uid() returns uuid
      language sql
      stable
      as $fn$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $fn$;
  end if;
end
$$;

-- ===== Row Level Security (schema.md §5) =====
alter table organizations enable row level security;
create policy "organizations_org_read" on organizations for select
  using (id in (select org_id from org_members where user_id = auth.uid()));
create policy "organizations_org_write" on organizations for update
  using (id in (select org_id from org_members where user_id = auth.uid()))
  with check (id in (select org_id from org_members where user_id = auth.uid()));

alter table org_members enable row level security;
create policy "org_members_self_read" on org_members for select
  using (user_id = auth.uid());

alter table audit_log enable row level security;
create policy "audit_log_org_read" on audit_log for select
  using (org_id in (select org_id from org_members where user_id = auth.uid()));

alter table agent_events enable row level security;
create policy "agent_events_org_read" on agent_events for select
  using (org_id in (select org_id from org_members where user_id = auth.uid()));

do $$
declare
  t text;
  org_tables text[] := array[
    'founder_profile', 'products', 'intake', 'intake_messages', 'icp_versions',
    'expansion_segments', 'sources', 'source_chunks', 'companies', 'people',
    'person_history', 'leads', 'lead_citations', 'signals', 'competitors',
    'competitor_claims', 'competitor_pricing', 'company_uses_competitor',
    'enrichment_results', 'templates', 'value_props', 'sequences',
    'outreach_messages', 'approvals', 'email_events', 'suppression_list',
    'pipeline_events', 'jobs', 'provider_quota', 'api_cache', 'usage_events',
    'credit_wallet', 'cost_ledger', 'agent_runs', 'agent_messages',
    'agent_approvals', 'saved_views'
  ];
begin
  foreach t in array org_tables loop
    execute format('alter table %I enable row level security;', t);
    execute format(
      'create policy %I on %I for select using (org_id in (select org_id from org_members where user_id = auth.uid()));',
      t || '_org_read',
      t
    );
    execute format(
      'create policy %I on %I for all using (org_id in (select org_id from org_members where user_id = auth.uid())) with check (org_id in (select org_id from org_members where user_id = auth.uid()));',
      t || '_org_write',
      t
    );
  end loop;
end
$$;
