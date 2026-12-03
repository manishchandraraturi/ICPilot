-- ===== Outreach =====
create table templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  channel text not null check (channel in ('email', 'linkedin')),
  persona text,
  tone text,
  max_words int not null,
  cta text,
  body_skeleton text
);

create table value_props (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  product_id uuid not null references products(id),
  label text not null,
  text text not null
);

create table sequences (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid not null references leads(id),
  person_id uuid references people(id),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'completed')),
  created_at timestamptz default now()
);

create table outreach_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  sequence_id uuid not null references sequences(id),
  lead_id uuid not null references leads(id),
  step int not null,
  channel text not null check (channel in ('email', 'linkedin')),
  send_after_days int not null default 0,
  template_id uuid references templates(id),
  value_prop_id uuid references value_props(id),
  variant_id text not null,
  subject text,
  body text not null,
  signal_ids uuid[] not null default '{}',
  risk_flags jsonb not null default '[]',
  status text not null default 'needs_review' check (status in ('draft', 'needs_review', 'approved', 'rejected', 'queued', 'sent', 'delivered', 'opened', 'clicked', 'replied', 'bounced', 'failed', 'suppressed', 'manual_pending', 'manual_sent')),
  body_hash text generated always as (md5(coalesce(subject, '') || E'\n' || body)) stored,
  approved_hash text,
  approved_by uuid,
  approved_at timestamptz,
  rejected_reason text,
  provider text,
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint hitl_gate check (status in ('draft', 'needs_review', 'rejected') or (approved_by is not null and approved_hash = body_hash))
);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  message_id uuid not null references outreach_messages(id),
  decision text not null check (decision in ('approve', 'edit_approve', 'reject')),
  editor_user_id uuid not null,
  before_body text,
  after_body text,
  reason text,
  created_at timestamptz default now()
);

create table email_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  message_id uuid references outreach_messages(id),
  provider text not null,
  event_type text not null,
  raw jsonb,
  occurred_at timestamptz not null,
  received_at timestamptz default now()
);

create table suppression_list (
  org_id uuid not null,
  email text not null,
  reason text not null,
  created_at timestamptz default now(),
  primary key (org_id, email)
);

-- ===== Pipeline / audit =====
create table pipeline_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid not null references leads(id),
  from_stage text,
  to_stage text not null,
  actor_type text not null check (actor_type in ('ai', 'rep', 'system')),
  actor_id text,
  reason text,
  created_at timestamptz not null default now()
);

create table audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  ts timestamptz not null default now(),
  actor_type text not null check (actor_type in ('ai', 'rep', 'system')),
  actor_id text,
  action text not null,
  entity text not null,
  entity_id uuid,
  lead_id uuid,
  details jsonb not null default '{}'
);

-- ===== Infra =====
create table jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  type text not null,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  params jsonb not null default '{}',
  cursor jsonb not null default '{}',
  progress int not null default 0,
  total int,
  error text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table agent_events (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  run_id uuid,
  ts timestamptz not null default now(),
  type text not null,
  message text not null,
  data jsonb not null default '{}'
);

create table provider_quota (
  org_id uuid not null,
  provider text not null,
  period text not null,
  used int not null default 0,
  limit_ int not null,
  primary key (org_id, provider, period)
);

create table api_cache (
  key text primary key,
  org_id uuid,
  value jsonb not null,
  expires_at timestamptz not null
);

-- ===== Billing / metering (FLX) =====
create table usage_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_name text not null check (event_name in ('leads_enriched', 'outreach_sent', 'graph_queries_evaluated', 'llm_tokens')),
  quantity numeric(12, 3) not null,
  lead_id uuid,
  properties jsonb not null default '{}',
  occurred_at timestamptz not null default now(),
  synced boolean not null default false,
  sync_error text
);

create table credit_wallet (
  org_id uuid primary key,
  balance numeric(12, 2) not null default 0,
  updated_at timestamptz default now()
);

create table cost_ledger (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid,
  kind text not null,
  credits numeric(12, 2) not null,
  usd_equiv numeric(12, 4),
  created_at timestamptz default now()
);

-- ===== Agents (BND) =====
create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  goal text not null,
  status text not null default 'running',
  tokens_in bigint default 0,
  tokens_out bigint default 0,
  cost_usd numeric(12, 4) default 0,
  band_session_id text,
  created_at timestamptz default now()
);

create table agent_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  run_id uuid not null references agent_runs(id),
  from_role text not null check (from_role in ('planner', 'builder', 'reviewer', 'security', 'human')),
  to_role text,
  text text not null,
  tokens_in int default 0,
  tokens_out int default 0,
  cost_usd numeric(12, 6) default 0,
  ts timestamptz default now()
);

create table agent_approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  run_id uuid not null references agent_runs(id),
  kind text not null check (kind in ('schema_change', 'outreach_dispatch')),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid,
  decided_at timestamptz
);

-- ===== Saved views (DSN-06) =====
create table saved_views (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  user_id uuid not null,
  name text not null,
  route text not null,
  filters jsonb not null default '{}',
  created_at timestamptz default now()
);
