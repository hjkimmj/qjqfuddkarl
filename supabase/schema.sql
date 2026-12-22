-- Supabase SQL Editor에서 실행하세요.
create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  law_key text not null check (law_key in ('civil','patent','trademark','design')),
  article_id text not null,
  quote text not null,
  color text not null check (color in ('yellow','pink','blue','green')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, law_key, article_id, quote, color)
);
alter table public.highlights enable row level security;
create policy "Users can read own highlights" on public.highlights
  for select using (auth.uid() = user_id);
create policy "Users can insert own highlights" on public.highlights
  for insert with check (auth.uid() = user_id);
create policy "Users can update own highlights" on public.highlights
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own highlights" on public.highlights
  for delete using (auth.uid() = user_id);
create index if not exists highlights_user_law_idx on public.highlights(user_id, law_key);
