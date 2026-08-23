-- Migration 004: Chunks and Matryoshka 256-dim embeddings
-- Drops legacy 1536-dim embeddings table, adds excerpt column to pages,
-- creates chunk-level 256-dim vector store with HNSW index,
-- and defines match_unlinked_page_neighbors RPC for semantic radar.

-- Drop legacy monolithic embeddings table
drop table if exists embeddings cascade;

-- Add excerpt column to pages table if not already present
alter table pages
  add column if not exists excerpt text;

-- Create chunks table for chunk-level 256-dim vector embeddings
create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references pages(id) on delete cascade not null,
  ordinal int not null,
  chunk_hash text not null,
  text text not null,
  embedding extensions.vector(256),
  created_at timestamptz default now(),
  unique(page_id, ordinal)
);

-- Foreign-key and lookup indexes
create index if not exists chunks_page_id_idx on chunks(page_id);

-- HNSW vector cosine similarity index (m=16, ef_construction=64)
create index if not exists chunks_embedding_hnsw_idx on chunks
  using hnsw (embedding extensions.vector_cosine_ops)
  with (m = 16, ef_construction = 64);

-- Row Level Security
alter table chunks enable row level security;

create policy "chunks_select_authenticated" on chunks
  for select to authenticated using (true);

-- Postgres RPC: match_unlinked_page_neighbors
-- Queries the nearest semantic neighbors of a target page that are not yet connected
-- by an edge and have not been rejected by human review.
create or replace function match_unlinked_page_neighbors(
  target_page_id uuid,
  match_count int default 5,
  similarity_threshold float default 0.6
)
returns table (
  page_id uuid,
  title text,
  similarity float,
  excerpt text,
  kind text
)
language plpgsql
security definer
as $$
begin
  return query
  with target_chunks as (
    select embedding
    from chunks
    where chunks.page_id = target_page_id
      and chunks.embedding is not null
  ),
  candidate_chunks as (
    select
      c.page_id,
      max(1 - (c.embedding <=> t.embedding)) as sim
    from chunks c
    cross join target_chunks t
    where c.page_id != target_page_id
      and c.embedding is not null
      -- Exclude existing edges in either direction
      and not exists (
        select 1 from edges e
        where (e.source_page_id = target_page_id and e.target_page_id = c.page_id)
           or (e.source_page_id = c.page_id and e.target_page_id = target_page_id)
      )
      -- Exclude previously rejected link pairs
      and not exists (
        select 1 from rejected_links r
        where (r.from_page_id = target_page_id and r.to_page_id = c.page_id)
           or (r.from_page_id = c.page_id and r.to_page_id = target_page_id)
      )
    group by c.page_id
    having max(1 - (c.embedding <=> t.embedding)) >= similarity_threshold
  )
  select
    p.id as page_id,
    p.title,
    cc.sim as similarity,
    p.excerpt,
    p.kind
  from candidate_chunks cc
  join pages p on p.id = cc.page_id
  order by cc.sim desc
  limit match_count;
end;
$$;
