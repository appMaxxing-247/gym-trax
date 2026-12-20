-- Coaches rate on their own phones, and families get a push when colors arrive (v1.2, Dec 20).
--
-- * coach_rate_practice(): a linked coach starts or adds to an athlete's practice report. Each
--   coach sets only their own colors; a color another coach gave stays theirs.
-- * Push: phones register Expo push tokens; a notification row per family member is queued when
--   a coach sends colors or the family submits a report, and pg_net posts it to Expo's push
--   service after the transaction commits.

-- ---------------------------------------------------------------------------------------------
-- Coach writes skip the family's 24-hour edit lock; coaches have their own window instead:
-- practices from the last 3 days. coach_rate_practice() marks its own transaction.
-- ---------------------------------------------------------------------------------------------

create function private.is_coach_write() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(current_setting('gymtrax.coach_write', true), '') = 'on';
$$;

create or replace function private.guard_practice_entry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.finalized_at := case when new.status = 'final' then now() end;
    return new;
  end if;

  -- Updates made by foreign-key cascades (a deleted slot or user account) are not edits.
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if old.status = 'final' then
    if new.status = 'draft' then
      raise exception 'a submitted entry cannot go back to draft' using errcode = '23514';
    end if;
    if old.finalized_at < now() - private.entry_edit_window() and not private.is_coach_write() then
      raise exception 'entries can only be edited within % of submitting', private.entry_edit_window()
        using errcode = '42501';
    end if;
    new.finalized_at := old.finalized_at;
  elsif new.status = 'final' then
    new.finalized_at := now();
  else
    new.finalized_at := null;
  end if;

  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;

create or replace function private.guard_event_rating() returns trigger
language plpgsql set search_path = '' as $$
declare
  e public.practice_entry;
  row_entry uuid := coalesce(new.entry_id, old.entry_id);
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;

  select * into e from public.practice_entry where id = row_entry;
  if e.status = 'final' and e.finalized_at < now() - private.entry_edit_window()
     and not private.is_coach_write() then
    raise exception 'entries can only be edited within % of submitting', private.entry_edit_window()
      using errcode = '42501';
  end if;

  if tg_op <> 'DELETE' and not exists (
    select 1 from public.event_type t join public.athlete a on a.id = new.athlete_id
    where t.code = new.event_code and a.discipline = any (t.disciplines)
  ) then
    raise exception 'event % is not rated for this athlete''s discipline', new.event_code
      using errcode = '23514';
  end if;

  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Push tokens: one row per phone (Expo push token), owned by the signed-in user on it.
-- ---------------------------------------------------------------------------------------------

create table public.push_token (
  token      text primary key check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  user_id    uuid not null references auth.users (id) on delete cascade,
  platform   text check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_token_user_idx on public.push_token (user_id);

alter table public.push_token enable row level security;
grant select, delete on public.push_token to authenticated;
revoke all on public.push_token from anon;
create policy "own tokens read" on public.push_token for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own tokens delete" on public.push_token for delete to authenticated
  using (user_id = (select auth.uid()));

-- A phone that signs in to another account moves its token to that account.
create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in to register for notifications' using errcode = '42501';
  end if;
  insert into public.push_token (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Notifications: queued in private.notification, sent through pg_net after commit.
-- ---------------------------------------------------------------------------------------------

-- pg_net ships with Supabase. The local test runner has no pg_net; its shim stubs net.http_post.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end;
$$;

create table private.notification (
  id         bigserial primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  request_id bigint  -- pg_net request id (net._http_response holds Expo's reply)
);

create function private.send_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  messages jsonb;
  request bigint;
begin
  select jsonb_agg(jsonb_build_object(
           'to', t.token, 'title', new.title, 'body', new.body, 'data', new.data, 'sound', 'default'))
    into messages
  from public.push_token t where t.user_id = new.user_id;

  if messages is null then
    return null;  -- no phones registered for this user
  end if;

  select net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := messages,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
  ) into request;

  update private.notification set sent_at = now(), request_id = request where id = new.id;
  return null;
end;
$$;

create trigger notification_send after insert on private.notification
  for each row execute function private.send_push();

create function private.color_name(r smallint) returns text
language sql immutable set search_path = '' as $$
  select case r when 4 then 'Blue' when 3 then 'Green' when 2 then 'Yellow' when 1 then 'Red' end;
$$;

-- The colors on a report, for a notification: "Overall Blue · Bars Green · Beam Yellow".
create function private.entry_summary(p_entry_id uuid) returns text
language sql stable set search_path = '' as $$
  select case
    when e.participation = 'absent' then 'Absent'
    else nullif(concat_ws(' · ',
      case when e.rating is not null then 'Overall ' || private.color_name(e.rating) end,
      (select string_agg(t.short_name || ' ' || private.color_name(r.rating), ' · ' order by t.sort_order)
       from public.event_rating r join public.event_type t on t.code = r.event_code
       where r.entry_id = e.id)
    ), '')
  end
  from public.practice_entry e where e.id = p_entry_id;
$$;

-- One notification per family member of the entry's athlete, except `p_skip_user`.
create function private.notify_family(p_entry_id uuid, p_skip_user uuid, p_title text, p_body text)
returns void
language sql security definer set search_path = '' as $$
  insert into private.notification (user_id, title, body, data)
  select distinct m.user_id, p_title, p_body,
         jsonb_build_object('entryId', e.id, 'athleteId', e.athlete_id)
  from public.practice_entry e
  join public.family_member m on m.family_id = e.family_id
  where e.id = p_entry_id and m.user_id is distinct from p_skip_user;
$$;

-- ---------------------------------------------------------------------------------------------
-- Family submit: unchanged, plus a "report ready" push the first time an entry is submitted.
-- Every family member's phones get it (the phone that submitted hides it while open).
-- ---------------------------------------------------------------------------------------------

create or replace function public.save_practice_entry(
  p_id            uuid,
  p_family_id     uuid,
  p_athlete_id    uuid,
  p_practice_date date,
  p_slot_id       uuid,
  p_participation public.participation,
  p_sentiment     public.sentiment,
  p_rating        smallint,
  p_coach_id      uuid,
  p_notes         text,
  p_status        public.entry_status,
  p_events        jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  was public.entry_status;
  athlete_name text;
begin
  select status into was from public.practice_entry where id = p_id;

  insert into public.practice_entry as pe
    (id, family_id, athlete_id, practice_date, slot_id, participation, sentiment, rating,
     coach_id, notes, status)
  values
    (p_id, p_family_id, p_athlete_id, p_practice_date, p_slot_id, p_participation, p_sentiment,
     p_rating, p_coach_id, nullif(btrim(p_notes), ''), p_status)
  on conflict (id) do update set
    participation = excluded.participation,
    sentiment     = excluded.sentiment,
    rating        = excluded.rating,
    coach_id      = excluded.coach_id,
    notes         = excluded.notes,
    status        = excluded.status;

  delete from public.event_rating r
  where r.entry_id = p_id
    and r.event_code not in (
      select x.event_code from jsonb_to_recordset(coalesce(p_events, '[]')) as x(event_code text)
    );

  insert into public.event_rating as r (family_id, athlete_id, entry_id, event_code, rating, coach_id, notes)
  select p_family_id, p_athlete_id, p_id, x.event_code, x.rating, x.coach_id, nullif(btrim(x.notes), '')
  from jsonb_to_recordset(coalesce(p_events, '[]'))
    as x(event_code text, rating smallint, coach_id uuid, notes text)
  on conflict (entry_id, event_code) do update set
    rating   = excluded.rating,
    coach_id = excluded.coach_id,
    notes    = excluded.notes;

  if p_status = 'final' and was is distinct from 'final' then
    select first_name into athlete_name from public.athlete where id = p_athlete_id;
    perform private.notify_family(
      p_id, null, athlete_name || '''s practice report',
      coalesce(private.entry_summary(p_id), 'Practice logged'));
  end if;

  return p_id;
end;
$$;

-- notify_family is reached through save_practice_entry (security invoker), so signed-in users
-- may call it; it only queues rows for the entry's own family.
grant usage on schema private to authenticated;
revoke all on function private.notify_family(uuid, uuid, text, text) from public;
revoke all on function private.entry_summary(uuid) from public;
revoke all on function private.color_name(smallint) from public;
grant execute on function private.notify_family(uuid, uuid, text, text) to authenticated;
grant execute on function private.entry_summary(uuid) to authenticated;
grant execute on function private.color_name(smallint) to authenticated;
grant execute on function private.is_coach_write() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- A linked coach rates a practice on their own phone.
-- p_events: [{"event_code": "bars", "rating": 4, "notes": "..."}, ...] — this coach's colors.
-- Starts the report if the athlete hasn't (submitted at once), or adds to the existing one.
-- Colors this coach gave earlier and leaves out now are removed; other coaches' colors stay.
-- ---------------------------------------------------------------------------------------------

create function public.coach_rate_practice(
  p_athlete_id    uuid,
  p_practice_date date,
  p_slot_id       uuid,
  p_new_entry_id  uuid,
  p_participation public.participation,
  p_sentiment     public.sentiment,
  p_rating        smallint,
  p_notes         text,
  p_events        jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.coach;
  a public.athlete;
  e public.practice_entry;
  x record;
  taken public.event_rating;
  taken_by text;
  today date := (now() at time zone 'utc')::date;
  events jsonb := coalesce(p_events, '[]');
  summary text[] := '{}';
  note text := nullif(btrim(p_notes), '');
begin
  select * into me from public.coach
  where athlete_id = p_athlete_id and user_id = auth.uid() and active;
  if me.id is null then
    raise exception 'you are not linked as a coach for this athlete' using errcode = '42501';
  end if;
  select * into a from public.athlete where id = p_athlete_id;

  if p_practice_date < today - 3 or p_practice_date > today + 1 then
    raise exception 'coaches can rate practices from the last 3 days' using errcode = '22023';
  end if;
  if p_participation = 'absent' then
    raise exception 'an absent practice has no colors' using errcode = '23514';
  end if;
  if p_rating is null and jsonb_array_length(events) = 0 then
    raise exception 'pick at least one color' using errcode = '23514';
  end if;

  perform set_config('gymtrax.coach_write', 'on', true);

  select * into e from public.practice_entry
  where athlete_id = p_athlete_id and practice_date = p_practice_date
    and slot_id is not distinct from p_slot_id
  for update;

  if e.id is null then
    insert into public.practice_entry
      (id, family_id, athlete_id, practice_date, slot_id, participation, sentiment, status)
    values
      (coalesce(p_new_entry_id, gen_random_uuid()), a.family_id, a.id, p_practice_date, p_slot_id,
       coalesce(p_participation, 'full'), p_sentiment, 'final')
    returning * into e;
  else
    if e.participation = 'absent' then
      raise exception 'this practice is marked absent' using errcode = '23514';
    end if;
    update public.practice_entry set
      participation = coalesce(p_participation, participation, 'full'),
      sentiment     = coalesce(p_sentiment, sentiment),
      notes         = case when note is null then notes
                           when notes is null then note
                           else notes || E'\n\n' || note end,
      status        = 'final'
    where id = e.id
    returning * into e;
  end if;
  if e.notes is null and note is not null then
    update public.practice_entry set notes = note where id = e.id returning * into e;
  end if;

  -- Overall color: one coach gives it.
  if p_rating is not null then
    if e.rating is not null and e.coach_id is distinct from me.id and e.coach_id is not null then
      select display_name into taken_by from public.coach where id = e.coach_id;
      raise exception '% already gave the overall color', taken_by using errcode = '23505';
    end if;
    update public.practice_entry set rating = p_rating, coach_id = me.id where id = e.id;
    summary := summary || ('Overall ' || private.color_name(p_rating));
  elsif e.coach_id = me.id then
    update public.practice_entry set rating = null, coach_id = null where id = e.id;
  end if;

  -- Event colors: each event belongs to the coach who rated it.
  for x in
    select r.event_code, r.rating, nullif(btrim(r.notes), '') as notes, t.short_name, t.sort_order
    from jsonb_to_recordset(events) as r(event_code text, rating smallint, notes text)
    left join public.event_type t on t.code = r.event_code
    order by t.sort_order
  loop
    select * into taken from public.event_rating where entry_id = e.id and event_code = x.event_code;
    if taken.id is not null and taken.coach_id is not null and taken.coach_id <> me.id then
      select display_name into taken_by from public.coach where id = taken.coach_id;
      raise exception '% was already rated by %', coalesce(x.short_name, x.event_code), taken_by
        using errcode = '23505';
    end if;
    insert into public.event_rating (family_id, athlete_id, entry_id, event_code, rating, coach_id, notes)
    values (a.family_id, a.id, e.id, x.event_code, x.rating, me.id, x.notes)
    on conflict (entry_id, event_code) do update
      set rating = excluded.rating, coach_id = excluded.coach_id, notes = excluded.notes;
    summary := summary || (coalesce(x.short_name, x.event_code) || ' ' || private.color_name(x.rating));
  end loop;

  delete from public.event_rating r
  where r.entry_id = e.id and r.coach_id = me.id
    and r.event_code not in (select y.event_code from jsonb_to_recordset(events) as y(event_code text));

  perform private.notify_family(
    e.id, auth.uid(), a.first_name || '''s practice report',
    me.display_name || ': ' || array_to_string(summary, ' · '));

  perform set_config('gymtrax.coach_write', 'off', true);
  return e.id;
end;
$$;

revoke all on function public.coach_rate_practice(
  uuid, date, uuid, uuid, public.participation, public.sentiment, smallint, text, jsonb
) from public, anon;
grant execute on function public.coach_rate_practice(
  uuid, date, uuid, uuid, public.participation, public.sentiment, smallint, text, jsonb
) to authenticated;
