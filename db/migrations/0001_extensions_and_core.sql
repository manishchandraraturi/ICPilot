create extension if not exists vector;
create extension if not exists pgcrypto;

-- ===== Tenancy =====
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  dispatch_mode text not null default 'dry_run' check (dispatch_mode in ('dry_run', 'sandbox', 'live')),
  created_at timestamptz default now()
);

create table org_members (
  org_id uuid references organizations(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member',
  primary key (org_id, user_id)
);

create table founder_profile (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  user_id uuid not null,
  full_name text,
  linkedin_url text,
  employers jsonb not null default '[]',
  schools jsonb not null default '[]',
  sender_name text,
  sender_email text,
  physical_address text
);

-- ===== Intake / Product =====
create table products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null,
  one_liner text,
  domain text,
  is_demo boolean not null default false,
  created_at timestamptz default now()
);

create table intake (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  product_id uuid not null references products(id),
  data jsonb not null default '{}',
  missing_fields text[] not null default '{}',
  completeness numeric(3, 2) not null default 0,
  updated_at timestamptz default now()
);

create table intake_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  intake_id uuid not null references intake(id),
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  created_at timestamptz default now()
);

-- ===== ICP =====
create table icp_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  product_id uuid not null references products(id),
  version int not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'archived')),
  fields jsonb not null,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz default now(),
  unique (product_id, version)
);

create table expansion_segments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  icp_version_id uuid not null references icp_versions(id),
  segment text not null,
  kind text not null check (kind in ('adjacent', 'emerging_vertical', 'non_obvious')),
  reasoning text not null,
  evidence_source_ids uuid[] not null default '{}',
  confidence numeric(3, 2) not null,
  status text not null default 'suggested' check (status in ('suggested', 'accepted', 'adjusted', 'dismissed')),
  adjusted_value jsonb,
  decided_by uuid,
  decided_at timestamptz
);

-- ===== Sources and RAG =====
create table sources (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  url text not null,
  title text,
  source_type text not null check (source_type in ('website', 'filing', 'press', 'job_posting', 'other')),
  text text not null,
  content_hash text not null,
  fetched_at timestamptz not null default now(),
  is_demo boolean not null default false,
  unique (org_id, url, content_hash)
);

create table source_chunks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  source_id uuid not null references sources(id) on delete cascade,
  chunk_index int not null,
  text text not null,
  embedding vector(768)
);

create index on source_chunks using hnsw (embedding vector_cosine_ops);
