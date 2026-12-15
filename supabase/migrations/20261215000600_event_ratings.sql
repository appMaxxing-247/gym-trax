-- Per-event (apparatus) colors, WAG only in v1 (decided Dec 15, moved up from v2 for the alpha).
-- Each event gets an optional 4..1 color, the coach who gave it, and an optional note. The
-- overall practice rating stays on practice_entry.

create table public.event_type (
  code        text primary key,
  name        text not null,
  short_name  text not null,
  disciplines public.discipline[] not null,
  sort_order  smallint not null
);

-- Olympic order for WAG. MAG apparatus get added here when MAG ratings arrive.
insert into public.event_type (code, name, short_name, disciplines, sort_order) values
  ('vault',        'Vault',          'Vault', '{WAG}', 1),
  ('bars',         'Uneven Bars',    'Bars',  '{WAG}', 2),
  ('beam',         'Balance Beam',   'Beam',  '{WAG}', 3),
  ('floor',        'Floor Exercise', 'Floor', '{WAG}', 4),
  ('conditioning', 'Conditioning',   'Cond.', '{WAG}', 5);

-- Lets event ratings point at (entry, athlete, family) together.
alter table public.practice_entry
  add constraint practice_entry_id_athlete_family_key unique (id, athlete_id, family_id);

create table public.event_rating (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null,
  athlete_id uuid not null,
  entry_id   uuid not null,
  event_code text not null references public.event_type (code),
  rating     smallint not null check (rating between 1 and 4), -- 4 blue (best) .. 1 red
  coach_id   uuid,
  notes      text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entry_id, event_code),
  foreign key (entry_id, athlete_id, family_id)
    references public.practice_entry (id, athlete_id, family_id) on delete cascade,
  -- The coach must be on this athlete's list.
  foreign key (coach_id, athlete_id) references public.coach (id, athlete_id)
    on delete set null (coach_id)
);
create index event_rating_entry_idx on public.event_rating (entry_id);
create index event_rating_family_idx on public.event_rating (family_id);
create index event_rating_coach_idx on public.event_rating (coach_id);

-- The event must be one of the athlete's discipline, and a submitted entry's events lock with
-- it after the edit window. Cascades (deleting an entry, athlete or account) are not edits.
create function private.guard_event_rating() returns trigger
language plpgsql set search_path = '' as $$
declare
  e public.practice_entry;
  row_entry uuid := coalesce(new.entry_id, old.entry_id);
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;

  select * into e from public.practice_entry where id = row_entry;
  if e.status = 'final' and e.finalized_at < now() - private.entry_edit_window() then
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

create trigger event_rating_guard before insert or update or delete on public.event_rating
  for each row execute function private.guard_event_rating();
create trigger event_rating_updated_at before update on public.event_rating
  for each row execute function private.set_updated_at();

alter table public.event_type   enable row level security;
alter table public.event_rating enable row level security;

grant select on public.event_type to authenticated;
grant select, insert, update, delete on public.event_rating to authenticated;
revoke all on public.event_type, public.event_rating from anon;

create policy "read events" on public.event_type for select to authenticated using (true);

-- Same rules as entries: any member reads and logs; the lock trigger guards old entries.
create policy "members read" on public.event_rating for select to authenticated
  using (private.is_family_member(family_id));
create policy "members insert" on public.event_rating for insert to authenticated
  with check (private.is_family_member(family_id));
create policy "members update" on public.event_rating for update to authenticated
  using (private.is_family_member(family_id)) with check (private.is_family_member(family_id));
create policy "members delete" on public.event_rating for delete to authenticated
  using (private.is_family_member(family_id));

-- ---------------------------------------------------------------------------
-- Save an entry and its event colors in one transaction (insert or update).
-- p_events: [{"event_code": "bars", "rating": 4, "coach_id": "...", "notes": "..."}, ...]
-- Events left out are removed from the entry.
-- ---------------------------------------------------------------------------

create function public.save_practice_entry(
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
begin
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

  return p_id;
end;
$$;

revoke all on function public.save_practice_entry(
  uuid, uuid, uuid, date, uuid, public.participation, public.sentiment, smallint, uuid, text,
  public.entry_status, jsonb
) from public, anon;
grant execute on function public.save_practice_entry(
  uuid, uuid, uuid, date, uuid, public.participation, public.sentiment, smallint, uuid, text,
  public.entry_status, jsonb
) to authenticated;
