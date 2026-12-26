-- ============================================================================
--  reserved_nicknames_rpc_draft.sql
--  클로 타운 예약어 · 레어닉 102개 — 서버 측 우회 방지 "초안" (feat/title-onboarding-v1)
-- ----------------------------------------------------------------------------
--  ⚠️⚠️ 이 파일은 초안입니다. **운영 DB(kopdlvsgbkmkfvjkabgj)에 실행하지 않았습니다.**
--      시은 님 복귀 후 승인을 받고 Supabase SQL Editor / migration 으로 따로 적용해 주세요.
--
--  근거: work/claw-town-onboarding/RESERVED_NICKNAMES_FINAL.md (2026-12-26 18:08 KST 확정 102개)
--  클라이언트: js/reserved-nicknames.js  (js/cloud.js 의 signup · changeNickname 에서 완전 일치 차단)
--
--  설계 요약
--   1) public.reserved_nicknames — 정규화(lower + trim)된 102개 목록을 표로 둔다.
--   2) BEFORE INSERT OR UPDATE OF nickname 트리거 — **신규 가입(INSERT) 또는 닉네임이 실제로 바뀐 UPDATE**
--      에서만 검사한다. 닉네임이 그대로인 UPDATE(로그인·save_player·코인 저장 등)는 즉시 통과하므로
--      기존 유저 20명(햇빛·꼴초시은·미미·레몬·클로타운 시장 등)의 로그인·플레이·저장에 영향이 없다.
--   3) 완전 일치(대소문자 무시)만 차단 — '꼴초시은' 처럼 '시은' 이 들어간 다른 닉네임은 그대로 허용.
--   4) 관리자/시은 님 우회(화이트리스트) 여부는 적용 전에 시은 님이 정한다 — 초안에는 우회 없음.
--
--  적용 전 확인
--   · public.players.nickname 컬럼과 실제 기존 유저 닉네임을 아래 "충돌 확인" 쿼리로 재확인 (0건이어야 함)
--   · 기존 유저 20명 중 닉네임이 목록에 걸리는 사람이 0명인지 트리거 생성 전에 확인
--   · RPC(signup_player / signup_player_with_privacy / change_nickname)는 이 레포 migrations 에
--     정의가 없어 직접 수정하지 않았다. 트리거만으로 INSERT·UPDATE 모든 경로가 막히며,
--     친절한 jsonb 오류를 먼저 돌려주고 싶으면 아래 [선택 B] 스니펫을 해당 RPC 안에 추가한다.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) 목록 표
-- ---------------------------------------------------------------------------
create table if not exists public.reserved_nicknames (
  nickname text primary key,          -- lower(btrim(...)) 로 정규화한 값
  reason   text not null,
  check (nickname = lower(btrim(nickname)) and length(nickname) > 0)
);
alter table public.reserved_nicknames enable row level security;
revoke all on public.reserved_nicknames from public, anon, authenticated;

insert into public.reserved_nicknames (nickname, reason) values
  -- 제작자 본명 (3)
  ('시은','제작자 본명'), ('김시은','제작자 본명'), ('시은이','제작자 본명'),
  -- 시은 님 직접 지정 (6)
  ('쇼콜라','직접 지정'), ('바닐라','직접 지정'), ('윤슬','직접 지정'), ('해환','직접 지정'), ('동주','직접 지정'), ('사랑','직접 지정'),
  -- 운영·공식 사칭 (24)
  ('관리자','운영 사칭'), ('운영자','운영 사칭'), ('개발자','운영 사칭'), ('gm','운영 사칭'), ('admin','운영 사칭'),
  ('administrator','운영 사칭'), ('system','운영 사칭'), ('공식','운영 사칭'), ('클로타운','운영 사칭'), ('clawtown','운영 사칭'),
  ('햇살갈피','운영 사칭'), ('haetsalgalpi','운영 사칭'), ('시장','운영 사칭'), ('시장님','운영 사칭'), ('피니','운영 사칭'),
  ('지피','운영 사칭'), ('모모','운영 사칭'), ('어드민','운영 사칭'), ('매니저','운영 사칭'), ('스태프','운영 사칭'),
  ('공지','운영 사칭'), ('master','운영 사칭'), ('official','운영 사칭'), ('staff','운영 사칭'),
  -- 핵심 NPC (3)
  ('리나','핵심 NPC'), ('파코','핵심 NPC'), ('에단','핵심 NPC'),
  -- 감성·자연·세계관 초레어 (16)
  ('행복','초레어'), ('희망','초레어'), ('하늘','초레어'), ('바다','초레어'), ('구름','초레어'), ('별빛','초레어'), ('달빛','초레어'), ('햇살','초레어'),
  ('노을','초레어'), ('새벽','초레어'), ('첫눈','초레어'), ('천사','초레어'), ('요정','초레어'), ('공주','초레어'), ('왕자','초레어'), ('핑크','초레어'),
  -- 메이플 시세 상위 2글자 레어닉 (50)
  ('라라','레어닉 2글자'), ('스타','레어닉 2글자'), ('하트','레어닉 2글자'), ('루나','레어닉 2글자'), ('아이','레어닉 2글자'),
  ('사과','레어닉 2글자'), ('여름','레어닉 2글자'), ('겨울','레어닉 2글자'), ('여우','레어닉 2글자'), ('세계','레어닉 2글자'),
  ('이별','레어닉 2글자'), ('여신','레어닉 2글자'), ('초코','레어닉 2글자'), ('소리','레어닉 2글자'), ('나나','레어닉 2글자'),
  ('소녀','레어닉 2글자'), ('우정','레어닉 2글자'), ('토끼','레어닉 2글자'), ('가을','레어닉 2글자'), ('민트','레어닉 2글자'),
  ('전설','레어닉 2글자'), ('메리','레어닉 2글자'), ('치즈','레어닉 2글자'), ('딸기','레어닉 2글자'), ('허니','레어닉 2글자'),
  ('수지','레어닉 2글자'), ('마리','레어닉 2글자'), ('기사','레어닉 2글자'), ('베리','레어닉 2글자'), ('백호','레어닉 2글자'),
  ('다크','레어닉 2글자'), ('하니','레어닉 2글자'), ('루비','레어닉 2글자'), ('루시','레어닉 2글자'), ('비비','레어닉 2글자'),
  ('소년','레어닉 2글자'), ('로즈','레어닉 2글자'), ('인형','레어닉 2글자'), ('야옹','레어닉 2글자'), ('뮤즈','레어닉 2글자'),
  ('뉴비','레어닉 2글자'), ('바비','레어닉 2글자'), ('해피','레어닉 2글자'), ('보스','레어닉 2글자'), ('코코','레어닉 2글자'),
  ('자유','레어닉 2글자'), ('고수','레어닉 2글자'), ('리즈','레어닉 2글자'), ('애기','레어닉 2글자'), ('노아','레어닉 2글자')
on conflict (nickname) do nothing;

-- 102개여야 한다
do $$
declare n integer;
begin
  select count(*) into n from public.reserved_nicknames;
  if n <> 102 then raise exception 'reserved_nicknames 개수가 102가 아니라 %개입니다', n; end if;
end $$;

-- 충돌 확인: 기존 players 중 닉네임이 목록과 완전 일치하는 사람 (0명이어야 함)
do $$
declare n integer;
begin
  select count(*) into n
    from public.players p
    join public.reserved_nicknames r on r.nickname = lower(btrim(p.nickname));
  if n > 0 then raise exception '기존 players 중 예약어와 겹치는 닉네임이 %명 있습니다 — 적용 중단', n; end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2) 검사 함수
-- ---------------------------------------------------------------------------
create or replace function public.is_reserved_nickname(p_nickname text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.reserved_nicknames r
    where r.nickname = lower(btrim(coalesce(p_nickname, '')))
  );
$$;
revoke all on function public.is_reserved_nickname(text) from public;
grant execute on function public.is_reserved_nickname(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) [A] 트리거 — 신규 INSERT · 닉네임이 실제로 바뀐 UPDATE 만 검사 (기존 유저 저장·로그인 무영향)
-- ---------------------------------------------------------------------------
create or replace function public.guard_reserved_nickname()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.nickname is not distinct from old.nickname then
    return new;                          -- 닉네임 그대로면 통과 (로그인·save_player 등)
  end if;
  if public.is_reserved_nickname(new.nickname) then
    raise exception '사용할 수 없는 닉네임이에요. 다른 닉네임을 정해 주세요' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists players_reserved_nickname_guard on public.players;
create trigger players_reserved_nickname_guard
  before insert or update of nickname on public.players
  for each row execute function public.guard_reserved_nickname();

-- ---------------------------------------------------------------------------
-- 4) [선택 B] RPC 안에서 친절한 jsonb 오류로 먼저 돌려주기 (RPC 본문은 레포에 없음 — 수동 추가)
--    signup_player / signup_player_with_privacy / change_nickname 본문 맨 앞에
--      if public.is_reserved_nickname(p_nickname) then
--        return jsonb_build_object('ok', false, 'error', '사용할 수 없는 닉네임이에요. 다른 닉네임을 정해 주세요');
--      end if;
--    (B 를 넣지 않아도 [A] 트리거가 예외로 막아 가입·변경이 거부된다. 클라이언트는 errEl 로 오류를 보여 준다.)
-- ---------------------------------------------------------------------------

commit;

-- ============================================================================
--  되돌리기 (rollback) — 적용 후 문제가 있으면 그대로 실행
-- ============================================================================
-- begin;
-- drop trigger if exists players_reserved_nickname_guard on public.players;
-- drop function if exists public.guard_reserved_nickname();
-- drop function if exists public.is_reserved_nickname(text);
-- drop table if exists public.reserved_nicknames;
-- commit;

-- ============================================================================
--  적용 후 확인 쿼리 (읽기 전용)
-- ============================================================================
-- select count(*) from public.reserved_nicknames;                        -- 102
-- select count(*) from public.players p join public.reserved_nicknames r
--   on r.nickname = lower(btrim(p.nickname));                            -- 0
-- select public.is_reserved_nickname('시은'),                            -- true
--        public.is_reserved_nickname('ADMIN'),                           -- true
--        public.is_reserved_nickname('꼴초시은');                         -- false
