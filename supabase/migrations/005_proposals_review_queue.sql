-- Migration 005: Proposals Review Queue
-- Unified human review queue for agent-proposed notes, questions, and links.
-- Invariant: Agents never write directly to pages or edges — all writes stage to proposals.

create table if not exists proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users default auth.uid(),
  type text not null check (type in ('note', 'link', 'question')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  source_agent text not null,
  confidence float,
  reasoning text,
  target_page_id uuid references pages(id) on delete set null,
  source_page_id uuid references pages(id) on delete set null,
  payload jsonb,
  created_at timestamptz default now()
);

-- Indexes for review queue filtering and lookups
create index if not exists proposals_status_idx on proposals(status);
create index if not exists proposals_type_idx on proposals(type);
create index if not exists proposals_target_page_id_idx on proposals(target_page_id);
create index if not exists proposals_source_page_id_idx on proposals(source_page_id);
create index if not exists proposals_created_at_idx on proposals(created_at desc);

-- Row Level Security
alter table proposals enable row level security;

create policy "proposals_select_authenticated" on proposals
  for select to authenticated using (true);

create policy "proposals_insert_authenticated" on proposals
  for insert to authenticated with check (true);

create policy "proposals_update_authenticated" on proposals
  for update to authenticated using (true);
