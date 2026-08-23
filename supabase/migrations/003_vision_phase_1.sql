-- Engram Vision Phase 1: Additive schema migration
--
-- Rollback SQL:
--   alter table edges drop column if exists confidence;
--   alter table pages drop column if exists depth;
--   alter table pages drop column if exists status;
--   alter table pages drop column if exists body;
--   alter table pages drop column if exists kind;
--   alter table pages drop column if exists source;

alter table pages
  add column if not exists source text not null default 'notion' check (source in ('notion', 'engram', 'agent')),
  add column if not exists kind text not null default 'notion_page' check (kind in ('notion_page', 'note', 'reference', 'question', 'investigation')),
  add column if not exists body text,
  add column if not exists status text check (status is null or status in ('open', 'answered', 'active', 'closed')),
  add column if not exists depth int;

alter table edges
  add column if not exists confidence float;
