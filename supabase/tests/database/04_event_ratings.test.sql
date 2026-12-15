-- Per-event colors (WAG) and save_practice_entry().
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');
insert into family (id) values
  ('00000000-0000-0000-0000-0000000000fa'),
  ('00000000-0000-0000-0000-0000000000fb');
insert into family_member (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000fa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('00000000-0000-0000-0000-0000000000fb', '22222222-2222-2222-2222-222222222222', 'owner');
insert into athlete (id, family_id, first_name, birth_year, discipline) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000fa', 'Reese', 2013, 'WAG'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000fa', 'Max',   2016, 'MAG'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000fb', 'Sam',   2015, 'WAG');
insert into coach (id, family_id, athlete_id, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Kim'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Lee'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a2', 'Coach Max'),
  ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000b1', 'Coach B');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

select results_eq('select code from event_type order by sort_order',
  $$values ('vault'::text), ('bars'), ('beam'), ('floor'), ('conditioning')$$,
  'WAG events in Olympic order, plus conditioning');

-- Save a submitted entry with three event colors.
select lives_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-15', null, 'full', 'focused', 4::smallint,
  '00000000-0000-0000-0000-0000000000c1', 'Great day', 'final',
  '[{"event_code":"bars","rating":4,"coach_id":"00000000-0000-0000-0000-0000000000c1","notes":"Kip!"},
    {"event_code":"beam","rating":2,"coach_id":"00000000-0000-0000-0000-0000000000c2","notes":" "},
    {"event_code":"floor","rating":3,"coach_id":"00000000-0000-0000-0000-0000000000c1"}]'::jsonb)$$,
  'An entry saves with its event colors');
select results_eq($$select event_code, rating, notes from event_rating order by event_code$$,
  $$values ('bars'::text, 4::smallint, 'Kip!'::text), ('beam', 2::smallint, null), ('floor', 3::smallint, null)$$,
  'Event colors and notes are stored; blank notes become null');

-- Saving again replaces the events: beam changes, floor removed, vault added.
select lives_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-15', null, 'full', 'focused', 3::smallint,
  '00000000-0000-0000-0000-0000000000c1', 'Edited', 'final',
  '[{"event_code":"bars","rating":4,"coach_id":"00000000-0000-0000-0000-0000000000c1","notes":"Kip!"},
    {"event_code":"beam","rating":3,"coach_id":"00000000-0000-0000-0000-0000000000c2"},
    {"event_code":"vault","rating":1,"coach_id":"00000000-0000-0000-0000-0000000000c2"}]'::jsonb)$$,
  'Editing within 24 hours replaces the event colors');
select results_eq($$select event_code, rating from event_rating order by event_code$$,
  $$values ('bars'::text, 4::smallint), ('beam', 3::smallint), ('vault', 1::smallint)$$,
  'Removed events are gone, changed ones updated, new ones added');
select is((select rating::int from practice_entry where id = '00000000-0000-0000-0000-0000000e0001'), 3,
  'The overall rating is updated too');

-- Rules
select throws_ok($$insert into event_rating (family_id, athlete_id, entry_id, event_code, rating)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1',
          '00000000-0000-0000-0000-0000000e0001', 'bars', 5)$$,
  '23514', null, 'Event color must be 1 to 4');
select throws_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a2', '2026-12-15', null, 'full', null, 4::smallint,
  '00000000-0000-0000-0000-0000000000c3', null, 'final',
  '[{"event_code":"bars","rating":4,"coach_id":"00000000-0000-0000-0000-0000000000c3"}]'::jsonb)$$,
  '23514', null, 'MAG athletes have no event colors in v1');
select is((select count(*)::int from practice_entry where id = '00000000-0000-0000-0000-0000000e0002'), 0,
  'and the rejected save leaves no entry behind');
select throws_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-14', null, 'full', null, 4::smallint,
  '00000000-0000-0000-0000-0000000000c1', null, 'final',
  '[{"event_code":"beam","rating":4,"coach_id":"00000000-0000-0000-0000-0000000000c3"}]'::jsonb)$$,
  '23503', null, 'An event coach must be on this athlete''s list');

-- Lock after 24 hours
reset role;
set local session_replication_role = replica;
update practice_entry set finalized_at = now() - interval '25 hours' where id = '00000000-0000-0000-0000-0000000e0001';
set local session_replication_role = origin;
set local role authenticated;
select throws_ok($$update event_rating set rating = 1 where event_code = 'bars'$$,
  '42501', null, 'Event colors lock with the entry after 24 hours');
select throws_ok($$delete from event_rating where event_code = 'bars'$$,
  '42501', null, 'and cannot be removed either');

-- Another family
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';
select is((select count(*)::int from event_rating), 0, 'Another family sees none of these event colors');
select throws_ok($$insert into event_rating (family_id, athlete_id, entry_id, event_code, rating)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1',
          '00000000-0000-0000-0000-0000000e0001', 'vault', 4)$$,
  -- Refused before RLS runs: B can't see A's athlete, so the discipline check fails first.
  '23514', null, 'and cannot add one to family A''s entry');

-- Cascade
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from event_rating where family_id = '00000000-0000-0000-0000-0000000000fa'), 0,
  'Deleting the account removes event colors, even locked ones');

set local role anon;
select throws_ok('select * from event_rating', '42501', null, 'Signed-out users cannot read event colors');

select * from finish();
rollback;
