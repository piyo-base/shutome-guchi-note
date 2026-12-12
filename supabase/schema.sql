-- 姑グチノート（匿名掲示板） Supabase セットアップ用SQL
-- 旦那グチノートと同じSupabaseプロジェクトに、2つ目のテーブルとして追加する前提。
-- Supabaseダッシュボード → SQL Editor に全文を貼って Run するだけでOK

create extension if not exists pgcrypto;

create table if not exists public.shutome_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 60),
  body text not null check (char_length(body) between 1 and 1000),
  category text not null default 'その他'
    check (category in ('同居','子育て口出し','お金','行事・帰省','距離感','言い方','その他')),
  anger int not null default 2 check (anger between 1 and 3), -- 1:モヤッ 2:イラッ 3:限界
  empathy int not null default 0,
  reports int not null default 0,
  delete_key_hash text,
  created_at timestamptz not null default now()
);

create index if not exists shutome_posts_created_at_idx on public.shutome_posts (created_at desc);

alter table public.shutome_posts enable row level security;

-- 読む: 通報3件未満の投稿だけ公開
drop policy if exists "anyone can read visible shutome posts" on public.shutome_posts;
create policy "anyone can read visible shutome posts"
  on public.shutome_posts for select
  to anon, authenticated
  using (reports < 3);

-- 書く: 匿名で投稿可（empathy/reports は 0 でしか作れない）
drop policy if exists "anyone can post shutome" on public.shutome_posts;
create policy "anyone can post shutome"
  on public.shutome_posts for insert
  to anon, authenticated
  with check (empathy = 0 and reports = 0);

-- 更新・削除はポリシーを作らない = anonキーでは不可（管理者はダッシュボードから削除）

-- 削除キーのハッシュ化（旦那グチノート側で作成済みの関数を再利用。なければ作る）
create or replace function public.hash_delete_key()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.delete_key_hash is not null then
    new.delete_key_hash := encode(digest(new.delete_key_hash, 'sha256'), 'hex');
  end if;
  return new;
end;
$$;
drop trigger if exists shutome_posts_hash_delete_key on public.shutome_posts;
create trigger shutome_posts_hash_delete_key
  before insert on public.shutome_posts
  for each row execute function public.hash_delete_key();

-- 共感ボタン用
create or replace function public.add_empathy_shutome(post_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.shutome_posts set empathy = empathy + 1 where id = post_id and reports < 3;
$$;

-- 通報用（3件で自動的に非表示になる）
create or replace function public.add_report_shutome(post_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.shutome_posts set reports = reports + 1 where id = post_id;
$$;

-- 削除キーで自分の投稿だけ消す
create or replace function public.delete_post_shutome(post_id uuid, delete_key text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  delete from public.shutome_posts
    where id = post_id
      and delete_key_hash is not null
      and delete_key_hash = encode(digest(delete_key, 'sha256'), 'hex');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- Data API（anonキー）からの読み書き権限。ハッシュ値は読めないよう列を限定する
grant select (id, title, body, category, anger, empathy, created_at)
  on table public.shutome_posts to anon, authenticated;
grant insert on table public.shutome_posts to anon, authenticated;
grant execute on function public.add_empathy_shutome(uuid) to anon, authenticated;
grant execute on function public.add_report_shutome(uuid) to anon, authenticated;
grant execute on function public.delete_post_shutome(uuid, text) to anon, authenticated;
