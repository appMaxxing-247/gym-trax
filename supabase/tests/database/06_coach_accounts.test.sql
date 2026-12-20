-- Coach accounts: invites, what linked coaches can read, coach_rate_practice(), and the push
-- notifications that reports queue. The deferred "has a color" check is forced with
-- `set constraints all immediate` where a statement should commit cleanly.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(31);

-- Parent P owns family A (athlete Reese, coaches Kim and Lee). Family B is someone else's.
-- C and D are coaches' accounts; S is a stranger.
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),  -- P
  ('22222222-2222-2222-2222-222222222222'),  -- family B owner
  ('33333333-3333-3333-3333-333333333333'),  -- C (Coach Kim)
  ('44444444-4444-4444-4444-444444444444'),  -- D (Coach Lee)
  ('55555555-5555-5555-5555-555555555555');  -- S
insert into family (id) values
  ('00000000-0000-0000-0000-0000000000fa'), ('00000000-0000-0000-0000-0000000000fb');
insert into family_member (family_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000fa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('00000000-0000-0000-0000-0000000000fb', '22222222-2222-2222-2222-222222222222', 'owner');
insert into athlete (id, family_id, first_name, birth_year, discipline) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000fa', 'Reese', 2013, 'WAG'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000fb', 'Sam',   2015, 'WAG');
insert into coach (id, family_id, athlete_id, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Kim'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', 'Coach Lee'),
  ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000b1', 'Coach B');

-- Invite codes cross role switches in this table.
create temp table codes (coach text primary key, code text);
grant all on codes to authenticated;

set local role authenticated;

-- Invites ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
insert into codes select 'kim', create_coach_invite('00000000-0000-0000-0000-0000000000c1');
select ok((select code ~ '^[A-HJ-NP-Z2-9]{12}$' from codes where coach = 'kim'),
  'An invite code is 12 easy-to-read characters');
select is((select count(*)::int from coach_invite), 1, 'The family sees its invite');

set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555"}';
select throws_ok($$select create_coach_invite('00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null, 'Only the family can invite its coaches');

set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';
select is_empty($$select 1 from athlete where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'Before accepting, the coach sees nothing');
select results_eq(
  $$select athlete_name, coach_name from accept_coach_invite(
      (select lower(substr(code, 1, 4) || '-' || substr(code, 5)) from codes where coach = 'kim'))$$,
  $$values ('Reese'::text, 'Coach Kim'::text)$$,
  'The coach accepts (case and dashes ignored) and learns who they coach');
select is((select count(*)::int from athlete), 1, 'The linked coach reads the athlete');
select is((select count(*)::int from coach), 2, 'and the athlete''s coach list');
select is_empty($$select 1 from athlete where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'but nothing from other families');

set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
select throws_ok($$select * from accept_coach_invite((select code from codes where coach = 'kim'))$$,
  'P0002', null, 'An invite works once');

-- The link is set only through invites.
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
select throws_ok($$update coach set user_id = '55555555-5555-5555-5555-555555555555'
  where id = '00000000-0000-0000-0000-0000000000c2'$$,
  '42501', null, 'A family cannot link an account to a coach directly');
select lives_ok($$update coach set display_name = 'Coach Lee Ann' where id = '00000000-0000-0000-0000-0000000000c2'$$,
  'but can still rename a coach');
insert into codes select 'lee', create_coach_invite('00000000-0000-0000-0000-0000000000c2');
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
select lives_ok($$select * from accept_coach_invite((select code from codes where coach = 'lee'))$$,
  'A second coach links the same way');

-- Coaches rate on their own phones -----------------------------------------------------
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';
select throws_ok($$insert into practice_entry (family_id, athlete_id, practice_date)
  values ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', current_date)$$,
  '42501', null, 'Coaches write only through coach_rate_practice');

select lives_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  '00000000-0000-0000-0000-0000000e0001', null, null, 4::smallint, 'Great focus',
  '[{"event_code":"bars","rating":3}]'::jsonb); set constraints all immediate$$,
  'A coach starts a report with an overall color and Bars');
select results_eq($$select status::text, rating::int, coach_id from practice_entry
    where id = '00000000-0000-0000-0000-0000000e0001'$$,
  $$values ('final'::text, 4, '00000000-0000-0000-0000-0000000000c1'::uuid)$$,
  'The report is submitted, with the overall color from that coach');

set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
select lives_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  null, null, null, null, null, '[{"event_code":"beam","rating":2,"notes":"Stick the landing"}]'::jsonb);
  set constraints all immediate$$,
  'Another coach adds Beam to the same report');
select throws_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  null, null, null, 3::smallint, null, '[]'::jsonb)$$,
  '23505', 'Coach Kim already gave the overall color', 'One coach gives the overall color');
select throws_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  null, null, null, null, null, '[{"event_code":"bars","rating":4}]'::jsonb)$$,
  '23505', null, 'A coach cannot overwrite another coach''s event color');

set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';
select lives_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  null, null, null, 4::smallint, null, '[]'::jsonb); set constraints all immediate$$,
  'A coach resubmits without Bars');
select results_eq($$select event_code, coach_id from event_rating
    where entry_id = '00000000-0000-0000-0000-0000000e0001' order by event_code$$,
  $$values ('beam'::text, '00000000-0000-0000-0000-0000000000c2'::uuid)$$,
  'Their Bars color is removed; the other coach''s Beam stays');

select throws_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date - 5, null,
  null, null, null, 4::smallint, null, '[]'::jsonb)$$,
  '22023', null, 'Coaches rate practices from the last 3 days');

set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555"}';
select throws_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  null, null, null, 4::smallint, null, '[]'::jsonb)$$,
  '42501', null, 'Someone who is not a linked coach cannot rate');

-- After the family's 24-hour window, coaches can still add their colors; the family cannot edit.
reset role;
set local session_replication_role = replica;  -- skip triggers to backdate the submit time
update practice_entry set finalized_at = now() - interval '2 days' where id = '00000000-0000-0000-0000-0000000e0001';
set local session_replication_role = origin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
select lives_ok($$select coach_rate_practice('00000000-0000-0000-0000-0000000000a1', current_date, null,
  null, null, null, null, null, '[{"event_code":"beam","rating":3},{"event_code":"floor","rating":4}]'::jsonb);
  set constraints all immediate$$,
  'A coach adds colors after the family''s edit window has closed');
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
select throws_ok($$update practice_entry set notes = 'changed' where id = '00000000-0000-0000-0000-0000000e0001'$$,
  '42501', null, 'while the family''s own edits stay locked');

-- Notifications -------------------------------------------------------------------------
reset role;
select results_eq($$select user_id, title, body from private.notification order by id limit 1$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, 'Reese''s practice report'::text,
           'Coach Kim: Overall Blue · Bars Green'::text)$$,
  'A coach''s colors queue a push for the family, naming the coach and colors');
select is((select count(*)::int from private.notification
           where user_id in ('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444')), 0,
  'Coaches are not notified about their own colors');
select is((select count(*)::int from net.test_requests), 0, 'Nothing is sent while no phone is registered');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
select throws_ok($$select register_push_token('not-a-token', 'ios')$$,
  '23514', null, 'Only Expo push tokens are accepted');
select register_push_token('ExponentPushToken[parent-phone]', 'ios');
select lives_ok($$select save_practice_entry('00000000-0000-0000-0000-0000000e0002',
  '00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000a1', current_date - 1, null,
  'full', null, 2::smallint, '00000000-0000-0000-0000-0000000000c1', null, 'final', '[]'::jsonb);
  set constraints all immediate$$,
  'The family submits a report on the athlete''s phone');
reset role;
select ok(exists (
    select 1 from net.test_requests
    where url = 'https://exp.host/--/api/v2/push/send'
      and body @> '[{"to": "ExponentPushToken[parent-phone]", "body": "Overall Yellow"}]'),
  'The submitted report is pushed to the parent''s registered phone');

-- Unlinking ------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
select unlink_coach('00000000-0000-0000-0000-0000000000c1');
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';
select is_empty($$select 1 from athlete$$, 'An unlinked coach no longer sees the athlete');

select * from finish();
rollback;
