-- create_athlete_profile(): onboarding's single, all-or-nothing save.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(8);

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');
insert into family (id) values ('00000000-0000-0000-0000-0000000000fa');
insert into family_member (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000fa', '11111111-1111-1111-1111-111111111111', 'owner');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

select isnt(
  create_athlete_profile(
    '00000000-0000-0000-0000-0000000000fa', '  Reese ', 2013::smallint, 'WAG', 'USAG_DP', '8',
    'Emerald City Gymnastics', '', array['Coach Kim', '  ', 'Coach Lee'],
    '[{"weekday":1,"start_time":"16:00","end_time":"19:00","time_zone":"America/Los_Angeles"},
      {"weekday":3,"start_time":"16:00","end_time":"19:00","time_zone":"America/Los_Angeles"}]'::jsonb),
  null, 'The owner creates an athlete with coaches and schedule');

select results_eq('select first_name, club_city from athlete', $$values ('Reese'::text, null::text)$$,
  'Names are trimmed and a blank city is stored as null');
select results_eq('select display_name from coach order by display_name',
  $$values ('Coach Kim'::text), ('Coach Lee')$$, 'Blank coach names are skipped');
select is((select count(*)::int from practice_slot), 2, 'Both practice slots are saved');

select throws_ok($$select create_athlete_profile(
    '00000000-0000-0000-0000-0000000000fa', 'Max', 2016::smallint, 'MAG', null, null, null, null,
    array['Coach Lee'],
    '[{"weekday":2,"start_time":"19:00","end_time":"17:00","time_zone":"America/Los_Angeles"}]'::jsonb)$$,
  '23514', null, 'A bad schedule rejects the whole profile');
select is((select count(*)::int from athlete where first_name = 'Max'), 0, 'and no partial athlete is left behind');

set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';
select throws_ok($$select create_athlete_profile(
    '00000000-0000-0000-0000-0000000000fa', 'Intruder', 2014::smallint, 'WAG', null, null, null, null,
    array[]::text[], '[]'::jsonb)$$,
  '42501', null, 'Someone outside the family cannot add an athlete to it');

reset request.jwt.claims;
set local role anon;
select throws_ok($$select create_athlete_profile(
    '00000000-0000-0000-0000-0000000000fa', 'Anon', 2014::smallint, 'WAG', null, null, null, null,
    array[]::text[], '[]'::jsonb)$$,
  '42501', null, 'Signed-out users cannot call it');

select * from finish();
rollback;
