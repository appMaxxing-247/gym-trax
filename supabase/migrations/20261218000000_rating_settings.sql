-- Per-athlete rating settings (alpha feedback, Dec 18): coaches may give only an overall
-- practice color, only event colors, or both; some events (often Conditioning) may be left out
-- and rolled into the overall color; younger athletes may see smiley faces instead of circles.

alter table public.athlete
  add column show_overall  boolean not null default true,
  add column show_events   boolean not null default true,
  -- Event codes (event_type.code) this athlete's coaches don't rate.
  add column hidden_events text[] not null default '{}',
  add column rating_style  text not null default 'colors'
    check (rating_style in ('colors', 'faces')),
  add constraint athlete_rates_something check (show_overall or show_events);

-- A submitted practice no longer needs the overall color: it needs an overall color or at least
-- one event color. Event colors are separate rows, so that part is checked at commit (below).
alter table public.practice_entry drop constraint final_is_complete;
alter table public.practice_entry add constraint final_is_complete check (
  status = 'draft' or (participation is not null and finalized_at is not null)
);
-- A submitted overall color always names its coach.
alter table public.practice_entry add constraint final_rating_has_coach check (
  status = 'draft' or rating is null or coach_id is not null
);

-- At commit: a submitted, non-absent entry has an overall color or at least one event color.
-- Deferred, so save_practice_entry can write the entry and then its events in one transaction.
create function private.check_entry_has_color() returns trigger
language plpgsql set search_path = '' as $$
declare
  e public.practice_entry;
  entry uuid;
begin
  -- (An if, not a case: PL/pgSQL resolves every branch against the row's own columns.)
  if tg_table_name = 'event_rating' then
    entry := old.entry_id;
  else
    entry := new.id;
  end if;
  select * into e from public.practice_entry where id = entry;

  -- Gone (deleted with its athlete or account), a draft, or absent: nothing to check.
  if e.id is null or e.status = 'draft' or e.participation = 'absent' then
    return null;
  end if;

  if e.rating is null and not exists (select 1 from public.event_rating r where r.entry_id = e.id) then
    raise exception 'a submitted practice needs an overall color or at least one event color'
      using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger practice_entry_has_color
  after insert or update on public.practice_entry
  deferrable initially deferred
  for each row execute function private.check_entry_has_color();

-- Removing the last event color from a submitted, events-only entry is caught too.
create constraint trigger event_rating_keeps_color
  after delete on public.event_rating
  deferrable initially deferred
  for each row execute function private.check_entry_has_color();
