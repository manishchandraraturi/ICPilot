-- ===== Rule 1: Lead requires >= 1 verified citation (deferred constraint triggers) =====
create or replace function enforce_lead_has_verified_citation()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1
    from lead_citations
    where lead_id = new.id
      and verified = true
  ) then
    raise exception 'lead % requires at least one verified citation', new.id
      using errcode = 'check_violation';
  end if;
  return null;
end
$$;

create constraint trigger trg_lead_requires_verified_citation
  after insert on leads
  deferrable initially deferred
  for each row
  execute function enforce_lead_has_verified_citation();

create or replace function enforce_lead_citation_retained()
returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from leads where id = old.lead_id) then
    if not exists (
      select 1
      from lead_citations
      where lead_id = old.lead_id
        and verified = true
    ) then
      raise exception 'lead % cannot lose its last verified citation', old.lead_id
        using errcode = 'check_violation';
    end if;
  end if;
  return null;
end
$$;

create constraint trigger trg_lead_citation_retained
  after update or delete on lead_citations
  deferrable initially deferred
  for each row
  execute function enforce_lead_citation_retained();

-- ===== Rule 3: audit_log is append-only =====
create or replace function audit_log_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log is append-only';
end
$$;

create trigger audit_log_no_update
  before update or delete on audit_log
  for each row
  execute function audit_log_immutable();

-- ===== Rule 4: Suppressed email can never reach queued or sent =====
create index if not exists idx_enrichment_results_lead_field
  on enrichment_results (org_id, lead_id, field);

create index if not exists idx_suppression_list_org_lower_email
  on suppression_list (org_id, lower(email));

create or replace function enforce_suppression_list()
returns trigger
language plpgsql
as $$
begin
  if new.channel = 'email' and new.status in ('queued', 'sent') then
    if exists (
      select 1
      from enrichment_results er
      join suppression_list sl
        on sl.org_id = new.org_id
       and lower(sl.email) = lower(er.value)
      left join leads l on l.id = new.lead_id
      left join sequences s on s.id = new.sequence_id
      where er.org_id = new.org_id
        and er.field = 'email'
        and er.value is not null
        and (
          er.lead_id = new.lead_id
          or (l.primary_person_id is not null and er.person_id = l.primary_person_id)
          or (s.person_id is not null and er.person_id = s.person_id)
        )
    ) then
      raise exception 'cannot queue or send email to suppressed recipient for lead %', new.lead_id
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end
$$;

create trigger trg_outreach_suppression_check
  before insert or update on outreach_messages
  for each row
  execute function enforce_suppression_list();
