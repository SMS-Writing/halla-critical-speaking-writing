-- =====================================================================
-- 한라대학교 〈사고와 표현〉 · 요약문으로 시작하는 AI·동료 피드백 글쓰기
-- 새 Supabase 프로젝트에서 처음 한 번 실행하는 설정 (고려대 수업과 다른 데이터베이스)
-- 사용법: 아래 [바꿀 곳] 한 군데를 고친 뒤, 이 파일 전체를
--         Supabase > SQL Editor > New query 에 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
-- =====================================================================
set check_function_bodies = off; -- 함수가 뒤에서 만드는 표를 참조해도 처음 실행에서 멈추지 않게

-- [바꿀 곳] 교수자 코드: 교수자로 가입할 때만 쓰는 비밀 코드 (학생에게 알려 주지 마세요)
create table if not exists public.settings(key text primary key, value text not null);
insert into public.settings(key,value) values ('teacher_code','교수자코드를-바꾸세요')
  on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------
-- 이하 수정하지 마세요 (분반은 교수자 화면 '🔑 분반·코드'에서 만듭니다)
-- ---------------------------------------------------------------------
create table if not exists public.classes(
  code text primary key,
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('student','teacher')),
  class_code text references public.classes(code),
  created_at timestamptz not null default now()
);
-- 동명이인 구분: 학과와 학번 끝 4자리만 저장 (전체 학번은 저장하지 않음)
alter table public.profiles add column if not exists dept text not null default '';
alter table public.profiles add column if not exists sid4 text not null default '';
create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;
create or replace function public.my_class() returns text
language sql stable security definer set search_path = public as $$
  select class_code from public.profiles where id = auth.uid();
$$;
drop function if exists public.join_class(text, text, text);
create or replace function public.join_class(p_name text, p_code text, p_teacher_code text default null, p_dept text default '', p_sid text default '')
returns text language plpgsql security definer set search_path = public as $$
declare r text := 'student'; s4 text := right(regexp_replace(coalesce(p_sid,''), '\D', '', 'g'), 4);
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception '이름을 입력하세요'; end if;
  if coalesce(p_teacher_code,'') <> '' then
    if p_teacher_code = (select value from public.settings where key = 'teacher_code') then r := 'teacher';
    else raise exception '교수자 코드가 올바르지 않습니다'; end if;
  end if;
  if r = 'student' and not exists(select 1 from public.classes where code = upper(trim(p_code))) then
    raise exception '수업 참여 코드가 올바르지 않습니다';
  end if;
  insert into public.profiles(id, name, role, class_code, dept, sid4)
  values (auth.uid(), trim(p_name), r, case when r = 'student' then upper(trim(p_code)) else null end, trim(coalesce(p_dept,'')), s4)
  on conflict (id) do update set name = excluded.name, dept = excluded.dept, sid4 = excluded.sid4;
  return r;
end $$;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.classes, public.profiles to authenticated;
revoke all on public.settings from anon, authenticated;
revoke all on function public.join_class(text, text, text, text, text) from public, anon;
grant execute on function public.join_class(text, text, text, text, text) to authenticated;
grant execute on function public.is_teacher(), public.my_class() to authenticated;
alter table public.settings enable row level security;
alter table public.classes  enable row level security;
alter table public.profiles enable row level security;
drop policy if exists classes_sel on public.classes;
create policy classes_sel on public.classes for select to authenticated using (public.is_teacher());
drop policy if exists classes_ins on public.classes;
create policy classes_ins on public.classes for insert to authenticated with check (public.is_teacher());
drop policy if exists profiles_sel on public.profiles;
create policy profiles_sel on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_teacher() or role = 'teacher' or class_code = public.my_class());

-- 교수자가 학생 비밀번호를 임시 비밀번호로 초기화
create extension if not exists pgcrypto with schema extensions;
create or replace function public.teacher_reset_password(p_uid uuid, p_pw text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_teacher() then raise exception '교수자만 할 수 있습니다'; end if;
  if not exists(select 1 from public.profiles where id = p_uid and role = 'student') then raise exception '학생 계정이 아닙니다'; end if;
  if length(coalesce(p_pw,'')) < 8 then raise exception '비밀번호는 8자 이상이어야 합니다'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_pw, extensions.gen_salt('bf')), updated_at = now() where id = p_uid;
end $$;
revoke all on function public.teacher_reset_password(uuid, text) from public, anon;
grant execute on function public.teacher_reset_password(uuid, text) to authenticated;
create table if not exists public.roster(
  class_code text not null references public.classes(code) on delete cascade,
  grp int not null,
  ord int not null,
  name text not null,
  dept text not null default '',
  sid4 text not null default '',
  student uuid references public.profiles(id) on delete set null,
  absent boolean not null default false,
  primary key(class_code, grp, ord)
);
alter table public.roster add column if not exists sid4 text not null default '';
grant select, insert, update, delete on public.roster to authenticated;
alter table public.roster enable row level security;
drop policy if exists ro_all on public.roster;
create policy ro_all on public.roster for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- 학생이 로그인하면 같은 분반·같은 이름의 명단 칸에 자기 계정을 연결
create or replace function public.link_roster() returns void
language plpgsql security definer set search_path = public as $$
declare me public.profiles%rowtype; k tid;
begin
  if exists(select 1 from public.roster where student = auth.uid()) then return; end if;
  select * into me from public.profiles where id = auth.uid() and role = 'student';
  if not found then return; end if;
  -- 이름이 같고, 학번 끝 4자리·학과가 서로 어긋나지 않는 칸 (동명이인은 학번 끝 4자리로 가림)
  select r.ctid into k from public.roster r
   where r.class_code = me.class_code and r.student is null
     and regexp_replace(r.name, '\s', '', 'g') = regexp_replace(me.name, '\s', '', 'g')
     and (r.sid4 = '' or me.sid4 = '' or r.sid4 = me.sid4)
     and (r.dept = '' or me.dept = '' or replace(r.dept,' ','') = replace(me.dept,' ',''))
   order by (r.sid4 <> '' and r.sid4 = me.sid4) desc, r.grp, r.ord limit 1;
  if k is not null then update public.roster set student = auth.uid() where ctid = k; end if;
end $$;

-- 우리 조 (이름·순서·출석만, 학과는 주지 않음)
drop function if exists public.my_group();
create or replace function public.my_group() returns table(grp int, ord int, name text, student uuid, absent boolean, dept text, sid4 text)
language sql stable security definer set search_path = public as $$
  select r2.grp, r2.ord, r2.name, r2.student, r2.absent, r2.dept, r2.sid4
    from public.roster r1 join public.roster r2 on r2.class_code = r1.class_code and r2.grp = r1.grp
   where r1.student = auth.uid()
   order by r2.ord;
$$;

-- 내 검토 대상: 같은 조에서 화살표 방향 다음 사람(가입했고 결석이 아닌 사람), 끝이면 처음으로
create or replace function public.my_review_target() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me public.roster%rowtype; t uuid;
begin
  select * into me from public.roster where student = auth.uid() limit 1;
  if not found then return null; end if;
  select student into t from public.roster
   where class_code = me.class_code and grp = me.grp and student is not null and not absent and student <> me.student
   order by (ord <= me.ord), ord limit 1;
  return t;
end $$;
grant execute on function public.link_roster() to authenticated;
grant execute on function public.my_group() to authenticated;
grant execute on function public.my_review_target() to authenticated;
-- 조 모임: 우리 조 학생들의 요약문과 AI 판단만 볼 수 있음 (발표자 요약문을 화면에 띄우는 데 씀)
create or replace function public.s2_group_summaries() returns table(student uuid, summary text, ai jsonb)
language sql stable security definer set search_path = public as $$
  select w.owner, w.summary, w.ai
    from public.roster r1
    join public.roster r2 on r2.class_code = r1.class_code and r2.grp = r1.grp and r2.student is not null
    join public.s2_work w on w.owner = r2.student
   where r1.student = auth.uid();
$$;
revoke all on function public.s2_group_summaries() from public, anon;
grant execute on function public.s2_group_summaries() to authenticated;

notify pgrst, 'reload schema';
create table if not exists public.drafts(
  id uuid primary key default gen_random_uuid(),
  class_code text not null references public.classes(code) on delete cascade,
  owner_name text not null,
  student uuid references public.profiles(id) on delete set null,
  title text not null default '',
  body text not null,
  chars int not null default 0,
  file_name text not null default '',
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists drafts_class_idx on public.drafts(class_code, created_at desc);
grant select, insert, delete on public.drafts to authenticated;
alter table public.drafts enable row level security;
drop policy if exists df_sel on public.drafts;
create policy df_sel on public.drafts for select to authenticated using (public.is_teacher() or class_code = public.my_class());
drop policy if exists df_ins on public.drafts;
create policy df_ins on public.drafts for insert to authenticated
  with check (uploaded_by = auth.uid() and (public.is_teacher() or (student = auth.uid() and class_code = public.my_class())));
drop policy if exists df_del on public.drafts;
create policy df_del on public.drafts for delete to authenticated using (public.is_teacher() or uploaded_by = auth.uid());
-- 조 모임: 우리 조 학생들의 요약문과 AI 판단만 볼 수 있음 (발표자 요약문을 화면에 띄우는 데 씀)
create or replace function public.s2_group_summaries() returns table(student uuid, summary text, ai jsonb)
language sql stable security definer set search_path = public as $$
  select w.owner, w.summary, w.ai
    from public.roster r1
    join public.roster r2 on r2.class_code = r1.class_code and r2.grp = r1.grp and r2.student is not null
    join public.s2_work w on w.owner = r2.student
   where r1.student = auth.uid();
$$;
revoke all on function public.s2_group_summaries() from public, anon;
grant execute on function public.s2_group_summaries() to authenticated;

notify pgrst, 'reload schema';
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
  note text not null default '',
  note_at timestamptz,
  updated_at timestamptz not null default now()
);
-- 교수자에게 한 마디 (본인과 교수자만 봄)
alter table public.s2_work add column if not exists note text not null default '';
alter table public.s2_work add column if not exists note_at timestamptz;
-- 조 모임 토론 메모 (토론자로서 떠오른 말, 본인과 교수자만 봄)
alter table public.s2_work add column if not exists talk jsonb not null default '{}';
-- 요약문 제출 기록 (여러 번 올리면 모두 남고, 마지막 것이 보임)
alter table public.s2_work add column if not exists summary_hist jsonb not null default '[]';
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

-- 조 모임: 우리 조 학생들의 요약문과 AI 판단만 볼 수 있음 (발표자 요약문을 화면에 띄우는 데 씀)
create or replace function public.s2_group_summaries() returns table(student uuid, summary text, ai jsonb)
language sql stable security definer set search_path = public as $$
  select w.owner, w.summary, w.ai
    from public.roster r1
    join public.roster r2 on r2.class_code = r1.class_code and r2.grp = r1.grp and r2.student is not null
    join public.s2_work w on w.owner = r2.student
   where r1.student = auth.uid();
$$;
revoke all on function public.s2_group_summaries() from public, anon;
grant execute on function public.s2_group_summaries() to authenticated;


-- 시작하기 화면의 조 편성표: 우리 분반 전체 조와 순서(이름·학과·결석)
drop function if exists public.s2_class_roster();
create or replace function public.s2_class_roster() returns table(grp int, ord int, name text, dept text, absent boolean, sid4 text)
language sql stable security definer set search_path = public as $$
  select r.grp, r.ord, r.name, r.dept, r.absent, r.sid4 from public.roster r
   where r.class_code = public.my_class() order by r.grp, r.ord;
$$;
revoke all on function public.s2_class_roster() from public, anon;
grant execute on function public.s2_class_roster() to authenticated;

notify pgrst, 'reload schema';
