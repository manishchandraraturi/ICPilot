-- ===== Companies, people, leads =====
create table companies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  domain text,
  industry text,
  naics text,
  employee_count int,
  revenue_band text,
  hq_location text,
  hq_country text,
  description text,
  embedding vector(768),
  is_demo boolean not null default false,
  created_at timestamptz default now(),
  unique (org_id, domain)
);

create table people (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  company_id uuid references companies(id),
  full_name text not null,
  title text,
  seniority text,
  linkedin_url text,
  is_demo boolean not null default false,
  created_at timestamptz default now()
);

create table person_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  person_id uuid not null references people(id),
  kind text not null check (kind in ('employment', 'education')),
  org_name text not null,
  role text,
  start_year int,
  end_year int,
  source_id uuid references sources(id)
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  product_id uuid not null references products(id),
  icp_version_id uuid not null references icp_versions(id),
  company_id uuid not null references companies(id),
  primary_person_id uuid references people(id),
  stage text not null default 'matched' check (stage in ('matched', 'contacted', 'replied', 'meeting_booked', 'closed_won', 'closed_lost')),
  fit_score smallint,
  intent_score smallint,
  composite_score smallint,
  tier text check (tier in ('A', 'B', 'C')),
  score_breakdown jsonb,
  excluded boolean not null default false,
  exclusion_reason text,
  exclusion_source_id uuid references sources(id),
  likely_evaluating boolean not null default false,
  evaluating_reason text,
  owner_type text not null default 'ai' check (owner_type in ('ai', 'rep', 'system')),
  owner_user_id uuid,
  is_demo boolean not null default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (product_id, company_id)
);

create table lead_citations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid not null references leads(id) on delete cascade,
  subject text not null check (subject in ('company', 'person', 'signal', 'fit')),
  source_id uuid not null references sources(id),
  url text not null,
  quote text not null check (char_length(quote) between 8 and 400),
  verified boolean not null,
  verification_method text,
  verified_at timestamptz default now()
);

-- ===== Signals =====
create table signals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  company_id uuid not null references companies(id),
  type text not null check (type in ('funding', 'job_posting', 'exec_hire', 'tech_change', 'churn_risk', 'renewal_window', 'competitor_negative', 'pricing_change', 'press_mention', 'hiring_freeze')),
  title text not null,
  detail text,
  strength numeric(3, 2) default 0.5,
  source_id uuid not null references sources(id),
  quote text,
  detected_at timestamptz not null default now(),
  is_demo boolean not null default false
);

-- ===== Competitors =====
create table competitors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  product_id uuid not null references products(id),
  name text not null,
  domain text,
  category text not null check (category in ('direct', 'indirect', 'alternative')),
  positioning text,
  value_props jsonb not null default '[]',
  advantages_vs_us jsonb default '[]',
  differentiators_ours jsonb default '[]',
  is_demo boolean not null default false,
  created_at timestamptz default now()
);

create table competitor_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  competitor_id uuid not null references competitors(id) on delete cascade,
  claim text not null,
  source_id uuid not null references sources(id),
  quote text not null,
  verified boolean not null
);

create table competitor_pricing (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  competitor_id uuid not null references competitors(id) on delete cascade,
  tier_name text,
  price_text text,
  packaging text,
  is_public boolean not null default true,
  source_id uuid references sources(id)
);

create table company_uses_competitor (
  org_id uuid not null,
  company_id uuid not null references companies(id),
  competitor_id uuid not null references competitors(id),
  source_id uuid not null references sources(id),
  quote text,
  primary key (company_id, competitor_id)
);

-- ===== Enrichment =====
create table enrichment_results (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid references leads(id),
  person_id uuid references people(id),
  company_id uuid references companies(id),
  provider text not null check (provider in ('hunter', 'apollo', 'clearbit', 'prospeo', 'own_dns')),
  field text not null check (field in ('email', 'linkedin_url', 'domain', 'hq_location')),
  value text,
  status text not null check (status in ('verified', 'unverified', 'risky', 'not_found', 'not_configured', 'error')),
  confidence numeric(3, 2),
  mx_valid boolean,
  deliverability text,
  raw_ref text,
  created_at timestamptz default now()
);
