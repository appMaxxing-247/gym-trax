-- Data rules for profiles, schedules and practice entries.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');
insert into family (id) values ('00000000-0000-0000-0000-0000000000fa');
insert into family_member (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000fa', '11111111-1111-1111-1111-111111111111', 'owner');
insert into athlete (id, family_id, first_name, birth_year, discipline) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000fa', 'Reese', 2013, 'WAG');
insert into coach (id, family_id, athlete_id, display_name) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Kim');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

-- Ratings: 4 (blue, best) to 1 (red) -------------------------------------------
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, rating)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-01', 5)$$,
  '23514', null, 'Rating above 4 is rejected');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, rating)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-01', 0)$$,
  '23514', null, 'Rating below 1 is rejected');

-- Completeness -----------------------------------------------------------------
-- Checked at commit (deferred), so force the check inside the statement.
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, participation, coach_id, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-01', 'full',
          '00000000-0000-0000-0000-0000000000ca', 'final');
  set constraints all immediate$$,
  '23514', null, 'A submitted entry needs an overall or event color');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, participation, rating, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-01', 'full', 3, 'final')$$,
  '23514', null, 'A submitted entry needs the rating coach');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, participation, rating)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-01', 'absent', 2)$$,
  '23514', null, 'An absent practice has no rating');
select lives_ok($$insert into practice_entry (family_id, athlete_id, practice_date, participation, sentiment, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-02', 'absent', 'not_applicable', 'final')$$,
  'An absent practice can be submitted without a rating or coach');

-- One entry per athlete per practice ------------------------------------------
select lives_ok($$insert into practice_entry (family_id, athlete_id, practice_date, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-03', 'draft')$$,
  'An unscheduled practice entry can be started');
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date, status)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', '2026-12-03', 'draft')$$,
  '23505', null, 'A second entry for the same practice is rejected');

-- Profile and schedule ---------------------------------------------------------
select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline, program_code, level_code)
  values ('00000000-0000-0000-0000-0000000000fa', 'Max', 2016, 'MAG', 'USAG_XCEL', 'gold')$$,
  '23514', null, 'A program must offer the athlete''s discipline');
select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline, program_code)
  values ('00000000-0000-0000-0000-0000000000fa', 'Max', 2016, 'MAG', 'USAG_DP')$$,
  '23514', null, 'A program needs a level');
select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline, program_code, level_code)
  values ('00000000-0000-0000-0000-0000000000fa', 'Max', 2016, 'MAG', 'USAG_DP', '11')$$,
  '23503', null, 'The level must exist in the program');
select results_eq($$select code from program where available and 'MAG' = any (disciplines) order by sort_order$$,
  $$values ('USAG_DP'::text)$$, 'Club Gymnastics is a placeholder, hidden from MAG picklists');
select results_eq($$select code from program_level where program_code = 'CLUB' order by sort_order$$,
  $$values ('bronze'::text), ('silver'), ('gold'), ('platinum')$$, 'Club Gymnastics has its four levels in order');
select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline, program_code, level_code)
  values ('00000000-0000-0000-0000-0000000000fa', 'Max', 2016, 'MAG', 'CLUB', 'gold')$$,
  '23514', null, 'Club Gymnastics cannot be chosen while unavailable');
select throws_ok($$insert into athlete (family_id, first_name, birth_year, discipline)
  values ('00000000-0000-0000-0000-0000000000fa', '   ', 2016, 'MAG')$$,
  '23514', null, 'A first name is required');
select throws_ok($$insert into practice_slot (family_id, athlete_id, weekday, start_time, end_time, time_zone)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 1, '16:00', '19:00', 'Mars/Olympus')$$,
  '23514', null, 'The time zone must be real');
select throws_ok($$insert into practice_slot (family_id, athlete_id, weekday, start_time, end_time, time_zone)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 1, '19:00', '16:00', 'America/Los_Angeles')$$,
  '23514', null, 'A practice ends after it starts');

-- Submitting and the 24-hour edit window ---------------------------------------
insert into practice_entry (id, family_id, athlete_id, practice_date, participation, status)
values ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000fa',
        '00000000-0000-0000-0000-0000000000a1', '2026-12-10', 'full', 'draft');
update practice_entry set rating = 4, coach_id = '00000000-0000-0000-0000-0000000000ca', status = 'final'
where id = '00000000-0000-0000-0000-0000000e0001';

select isnt((select finalized_at from practice_entry where id = '00000000-0000-0000-0000-0000000e0001'), null,
  'Submitting stamps finalized_at');
select lives_ok($$update practice_entry set notes = 'Stuck her kip' where id = '00000000-0000-0000-0000-0000000e0001'$$,
  'A submitted entry can be edited within 24 hours');
select throws_ok($$update practice_entry set status = 'draft' where id = '00000000-0000-0000-0000-0000000e0001'$$,
  '23514', null, 'A submitted entry cannot go back to draft');

reset role;
set local session_replication_role = replica; -- skip triggers to backdate
update practice_entry set finalized_at = now() - interval '25 hours' where id = '00000000-0000-0000-0000-0000000e0001';
set local session_replication_role = origin;
set local role authenticated;

select throws_ok($$update practice_entry set rating = 1 where id = '00000000-0000-0000-0000-0000000e0001'$$,
  '42501', null, 'A submitted entry is locked after 24 hours');

-- Cascades are not edits ------------------------------------------------------
reset role;
insert into practice_slot (id, family_id, athlete_id, weekday, start_time, end_time, time_zone)
values ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000fa',
        '00000000-0000-0000-0000-0000000000a1', 3, '16:00', '19:00', 'America/Los_Angeles');
set local session_replication_role = replica;
update practice_entry set slot_id = '00000000-0000-0000-0000-0000000005a1' where id = '00000000-0000-0000-0000-0000000e0001';
set local session_replication_role = origin;
set local role authenticated;
select lives_ok($$delete from practice_slot where id = '00000000-0000-0000-0000-0000000005a1'$$,
  'Removing a practice from the schedule keeps its locked past entries');

-- Account deletion -------------------------------------------------------------
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from family where id = '00000000-0000-0000-0000-0000000000fa'), 0,
  'Deleting the owner''s account deletes the family');
select is((select count(*)::int from practice_entry), 0,
  'and every athlete, coach, schedule and entry under it');

select * from finish();
rollback;
