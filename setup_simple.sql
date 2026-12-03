-- 간결판(요약문으로 시작하는 AI·동료 피드백 글쓰기) 기록 표
-- 본편과 같은 Supabase 프로젝트에서 실행합니다. 계정·분반·조 편성(roster)·초고(drafts)는 본편 것을 그대로 씁니다.
-- 여러 번 실행해도 안전합니다. 기존 본편 자료는 건드리지 않습니다.

-- 내 기록: 요약문, AI 지적·수용 여부, 조 모임 기록, 받은 피드백 수용 여부, 수정 계획 (본인과 교수자만 봄)
create table if not exists public.s2_work(
  owner uuid primary key references public.profiles(id) on delete cascade,
  class_code text,
  summary text not null default '',
  summary_name text not null default '',
  summary_at timestamptz,
  ai jsonb not null default '{"text":"","items":[]}',
  notes jsonb not null default '[]',
  peer jsonb not null default '{}',
  plan jsonb not null default '{}',
  status text not null default '진행 중',
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.s2_work to authenticated;
alter table public.s2_work enable row level security;
drop policy if exists s2w_sel on public.s2_work;
create policy s2w_sel on public.s2_work for select to authenticated using (owner = auth.uid() or public.is_teacher());
drop policy if exists s2w_ins on public.s2_work;
create policy s2w_ins on public.s2_work for insert to authenticated with check (owner = auth.uid() and class_code = public.my_class());
drop policy if exists s2w_upd on public.s2_work;
create policy s2w_upd on public.s2_work for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid() and class_code = public.my_class());
drop policy if exists s2w_del on public.s2_work;
create policy s2w_del on public.s2_work for delete to authenticated using (owner = auth.uid());

-- 지정 동료 검토 글 (쓴 사람·받은 사람·교수자만 봄)
create table if not exists public.s2_review(
  reviewer uuid not null references public.profiles(id) on delete cascade,
  author uuid not null references public.profiles(id) on delete cascade,
  class_code text,
  content text not null default '',
  structure text not null default '',
  expression text not null default '',
  body text not null default '',
  updated_at timestamptz not null default now(),
  primary key(reviewer, author)
);
grant select, insert, update, delete on public.s2_review to authenticated;
alter table public.s2_review enable row level security;
drop policy if exists s2r_sel on public.s2_review;
create policy s2r_sel on public.s2_review for select to authenticated using (reviewer = auth.uid() or author = auth.uid() or public.is_teacher());
drop policy if exists s2r_ins on public.s2_review;
create policy s2r_ins on public.s2_review for insert to authenticated with check (reviewer = auth.uid() and author <> auth.uid() and class_code = public.my_class()
  and exists(select 1 from public.profiles p where p.id = author and p.class_code = public.my_class()));
drop policy if exists s2r_upd on public.s2_review;
create policy s2r_upd on public.s2_review for update to authenticated using (reviewer = auth.uid()) with check (reviewer = auth.uid() and class_code = public.my_class());
drop policy if exists s2r_del on public.s2_review;
create policy s2r_del on public.s2_review for delete to authenticated using (reviewer = auth.uid());

-- 동료 피드백 도움 정도 평가 (평가한 학생과 교수자만 봄. 평가받은 학생은 못 봄)
create table if not exists public.s2_rating(
  rater uuid not null references public.profiles(id) on delete cascade,
  giver uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('review','talk')),
  score int not null check (score between 1 and 5),
  note text not null default '',
  class_code text,
  updated_at timestamptz not null default now(),
  primary key(rater, giver, kind)
);
grant select, insert, update, delete on public.s2_rating to authenticated;
alter table public.s2_rating enable row level security;
drop policy if exists s2t_sel on public.s2_rating;
create policy s2t_sel on public.s2_rating for select to authenticated using (rater = auth.uid() or public.is_teacher());
drop policy if exists s2t_ins on public.s2_rating;
create policy s2t_ins on public.s2_rating for insert to authenticated with check (rater = auth.uid() and giver <> auth.uid() and class_code = public.my_class());
drop policy if exists s2t_upd on public.s2_rating;
create policy s2t_upd on public.s2_rating for update to authenticated using (rater = auth.uid()) with check (rater = auth.uid() and class_code = public.my_class());
drop policy if exists s2t_del on public.s2_rating;
create policy s2t_del on public.s2_rating for delete to authenticated using (rater = auth.uid());

-- 수업 타이머 (같은 분반 학생은 읽기만, 교수자가 조작)
create table if not exists public.s2_timer(
  class_code text primary key references public.classes(code) on delete cascade,
  timer_label text, timer_end timestamptz, timer_left int, timer_total int,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.s2_timer to authenticated;
alter table public.s2_timer enable row level security;
drop policy if exists s2m_sel on public.s2_timer;
create policy s2m_sel on public.s2_timer for select to authenticated using (class_code = public.my_class() or public.is_teacher());
drop policy if exists s2m_all on public.s2_timer;
create policy s2m_all on public.s2_timer for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

notify pgrst, 'reload schema';
