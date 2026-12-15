-- One family can never read or change another family's rows.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(28);

-- Fixtures, written as the table owner (bypasses RLS) ------------------------
-- A: owner of family fa.  B: owner of family fb.  C: athlete-role member of fa.
-- D: a new user with no family yet.
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222'),
  ('33333333-3333-3333-3333-333333333333'),
  ('44444444-4444-4444-4444-444444444444');

insert into family (id) values
  ('00000000-0000-0000-0000-0000000000fa'),
  ('00000000-0000-0000-0000-0000000000fb');
insert into family_member (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000fa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('00000000-0000-0000-0000-0000000000fa', '33333333-3333-3333-3333-333333333333', 'athlete'),
  ('00000000-0000-0000-0000-0000000000fb', '22222222-2222-2222-2222-222222222222', 'owner');

insert into athlete (id, family_id, first_name, birth_year, discipline, program_code, level_code) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000fa', 'Reese', 2013, 'WAG', 'USAG_DP', '8'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000fb', 'Sam',   2017, 'MAG', 'USAG_DP', '3');
insert into coach (id, family_id, athlete_id, display_name) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Kim'),
  ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000b1', 'Coach Lee');
insert into practice_slot (id, family_id, athlete_id, weekday, start_time, end_time, time_zone) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 1, '16:00', '19:00', 'America/Los_Angeles'),
  ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000b1', 2, '17:00', '19:00', 'America/Los_Angeles');
insert into practice_entry (id, family_id, athlete_id, practice_date, slot_id, participation, sentiment, rating, coach_id, notes, status) values
  ('00000000-0000-0000-0000-0000000e00a1', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-14', '00000000-0000-0000-0000-0000000005a1', 'full', 'focused', 4, '00000000-0000-0000-0000-0000000000ca', 'Great bars', 'final'),
  ('00000000-0000-0000-0000-0000000e00b1', '00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000b1', '2026-12-15', '00000000-0000-0000-0000-0000000005b1', 'full', 'focused', 3, '00000000-0000-0000-0000-0000000000cb', null, 'final');

-- Signed in as B ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';

select results_eq('select first_name from athlete', $$values ('Sam'::text)$$, 'B sees only their own athlete');
select is((select count(*)::int from coach), 1, 'B sees only their own coaches');
select is((select count(*)::int from practice_slot), 1, 'B sees only their own schedule');
select results_eq('select id from practice_entry', $$values ('00000000-0000-0000-0000-0000000e00b1'::uuid)$$, 'B sees only their own entries');
select is((select count(*)::int from family), 1, 'B sees only their own family');
select is((select count(*)::int from family_member), 1, 'B sees only their own family members');

select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline)
  values ('00000000-0000-0000-0000-0000000000fa', 'Intruder', 2014, 'WAG')$$,
  '42501', null, 'B cannot add an athlete to family A');
select throws_ok($$insert into coach (family_id, athlete_id, display_name)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Fake')$$,
  '42501', null, 'B cannot add a coach to family A');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-15', 'draft')$$,
  '42501', null, 'B cannot add an entry for family A');
select results_eq($$with u as (update practice_entry set notes = 'hacked'
  where id = '00000000-0000-0000-0000-0000000e00a1' returning 1) select count(*)::int from u$$,
  $$values (0)$$, 'B cannot change family A''s entry');
select results_eq($$with d as (delete from athlete
  where id = '00000000-0000-0000-0000-0000000000a1' returning 1) select count(*)::int from d$$,
  $$values (0)$$, 'B cannot delete family A''s athlete');
select throws_ok($$update athlete set family_id = '00000000-0000-0000-0000-0000000000fa'
  where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'B cannot move their athlete into family A');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, participation, rating, coach_id, status)
  values ('00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000b1', '2026-12-16', 'full', 4,
          '00000000-0000-0000-0000-0000000000ca', 'final')$$,
  '23503', null, 'B cannot credit family A''s coach in their own entry');
select throws_ok($$insert into family_member (family_id, user_id, role)
  values ('00000000-0000-0000-0000-0000000000fa', '22222222-2222-2222-2222-222222222222', 'guardian')$$,
  '42501', null, 'B cannot join family A');

-- Signed in as C, an athlete-role member of family A ---------------------------
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';

select results_eq('select first_name from athlete', $$values ('Reese'::text)$$, 'C sees their family''s athlete');
select lives_ok($$insert into practice_entry (family_id, athlete_id, practice_date, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-15', 'draft')$$,
  'C can start an entry');
select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline)
  values ('00000000-0000-0000-0000-0000000000fa', 'Sibling', 2015, 'WAG')$$,
  '42501', null, 'C cannot add athletes (owners and guardians only)');
select results_eq($$with d as (delete from practice_entry returning 1) select count(*)::int from d$$,
  $$values (0)$$, 'C cannot delete entries');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, status, created_by)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-13', 'draft',
          '11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'C cannot write an entry in someone else''s name');

-- Signed in as A ---------------------------------------------------------------
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

select is((select count(*)::int from practice_entry), 2, 'A sees both family A entries and none of B''s');
select ok((select count(*) from program_level) >= 16, 'Signed-in users can read the level list');
select throws_ok($$insert into program (code, name, disciplines, sort_order) values ('X', 'X', '{WAG}', 9)$$,
  '42501', null, 'Signed-in users cannot change the program list');

-- Signed in as D, with no family yet -------------------------------------------
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';

select is((select count(*)::int from athlete), 0, 'D sees no athletes before creating a family');
select isnt(public.create_family(), null, 'create_family() returns the new family id');
select is(public.create_family(),
  (select family_id from family_member where user_id = '44444444-4444-4444-4444-444444444444'),
  'create_family() is idempotent: a second call returns the same family');
select results_eq('select role::text from family_member', $$values ('owner'::text)$$, 'D is the owner of exactly one family');

-- Signed out -------------------------------------------------------------------
reset request.jwt.claims;
set local role anon;
select throws_ok('select * from athlete', '42501', null, 'Signed-out users cannot read athletes');
select throws_ok('select public.create_family()', '42501', null, 'Signed-out users cannot create a family');

select * from finish();
rollback;
