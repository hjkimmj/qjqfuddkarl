-- Supabase SQL Editor에서 실행하세요. 여러 번 실행해도 정책 중복 오류가 나지 않도록 구성했습니다.

create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  law_key text not null check (law_key in ('civil','patent','trademark','design')),
  article_id text not null,
  quote text not null,
  start integer,
  "end" integer,
  color text not null check (color in ('yellow','pink','blue','green')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, law_key, article_id, quote, color)
);
alter table public.highlights add column if not exists start integer;
alter table public.highlights add column if not exists "end" integer;
alter table public.highlights enable row level security;

drop policy if exists "Users can read own highlights" on public.highlights;
drop policy if exists "Users can insert own highlights" on public.highlights;
drop policy if exists "Users can update own highlights" on public.highlights;
drop policy if exists "Users can delete own highlights" on public.highlights;
create policy "Users can read own highlights" on public.highlights for select using (auth.uid() = user_id);
create policy "Users can insert own highlights" on public.highlights for insert with check (auth.uid() = user_id);
create policy "Users can update own highlights" on public.highlights for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own highlights" on public.highlights for delete using (auth.uid() = user_id);
create index if not exists highlights_user_law_idx on public.highlights(user_id, law_key);

create table if not exists public.article_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  law_key text not null check (law_key in ('civil','patent','trademark','design')),
  article_id text not null,
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, law_key, article_id)
);
alter table public.article_notes enable row level security;
drop policy if exists "Users can read own article notes" on public.article_notes;
drop policy if exists "Users can insert own article notes" on public.article_notes;
drop policy if exists "Users can update own article notes" on public.article_notes;
drop policy if exists "Users can delete own article notes" on public.article_notes;
create policy "Users can read own article notes" on public.article_notes for select using (auth.uid() = user_id);
create policy "Users can insert own article notes" on public.article_notes for insert with check (auth.uid() = user_id);
create policy "Users can update own article notes" on public.article_notes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own article notes" on public.article_notes for delete using (auth.uid() = user_id);
create index if not exists article_notes_user_law_idx on public.article_notes(user_id, law_key);
