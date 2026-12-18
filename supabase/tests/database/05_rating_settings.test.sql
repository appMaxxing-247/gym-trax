-- Per-athlete rating settings, and "a submitted practice has an overall or an event color".
-- That second rule is checked at commit (deferred); `set constraints all immediate` forces it
-- inside a test, which otherwise never commits.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');
insert into family (id) values ('00000000-0000-0000-0000-0000000000fa');
insert into family_member (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000fa', '11111111-1111-1111-1111-111111111111', 'owner');
insert into athlete (id, family_id, first_name, birth_year, discipline) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000fa', 'Reese', 2013, 'WAG');
insert into coach (id, family_id, athlete_id, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Kim');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

-- Settings ------------------------------------------------------------------------
select results_eq(
  $$select show_overall, show_events, hidden_events, rating_style from athlete
    where id = '00000000-0000-0000-0000-0000000000a1'$$,
  $$values (true, true, '{}'::text[], 'colors'::text)$$,
  'New athletes rate overall and events, no hidden events, color circles');

select lives_ok($$update athlete set show_overall = false, hidden_events = '{conditioning}', rating_style = 'faces'
  where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'The owner can switch to events only, hide Conditioning and use smiley faces');

select throws_ok($$update athlete set show_events = false where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'An athlete rates something: overall, events or both');

select throws_ok($$update athlete set rating_style = 'stickers' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Rating style is colors or faces');

-- Submitting ----------------------------------------------------------------------
select lives_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-15', null, 'full', 'focused', null, null, null, 'final',
  '[{"event_code":"bars","rating":4,"coach_id":"00000000-0000-0000-0000-0000000000c1"}]'::jsonb);
  set constraints all immediate$$,
  'An events-only practice can be submitted');

select throws_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-16', null, 'full', null, null, null, null, 'final', '[]'::jsonb);
  set constraints all immediate$$,
  '23514', null, 'A submitted practice with no colors at all is refused');

select lives_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-17', null, 'full', null, 3::smallint,
  '00000000-0000-0000-0000-0000000000c1', null, 'final', '[]'::jsonb);
  set constraints all immediate$$,
  'An overall-only practice can be submitted');

select throws_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0004', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-18', null, 'full', null, 3::smallint, null, null, 'final', '[]'::jsonb)$$,
  '23514', null, 'A submitted overall color names its coach');

select lives_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0005', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-19', null, 'absent', 'not_applicable', null, null, null, 'final', '[]'::jsonb);
  set constraints all immediate$$,
  'An absent practice needs no colors');

select lives_ok($$select save_practice_entry(
  '00000000-0000-0000-0000-0000000e0006', '00000000-0000-0000-0000-0000000000fa',
  '00000000-0000-0000-0000-0000000000a1', '2026-12-20', null, 'full', null, null, null, null, 'draft', '[]'::jsonb);
  set constraints all immediate$$,
  'A draft can be saved with no colors');

select throws_ok($$delete from event_rating where entry_id = '00000000-0000-0000-0000-0000000e0001';
  set constraints all immediate$$,
  '23514', null, 'Removing the last color from a submitted events-only practice is refused');

-- Deleting the account still cascades past the deferred check.
reset role;
select lives_ok($$delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
  set constraints all immediate$$,
  'Deleting the owner deletes the family, entries and event colors');

select * from finish();
rollback;
