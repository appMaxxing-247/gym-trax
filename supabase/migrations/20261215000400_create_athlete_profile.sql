-- Create an athlete with their coaches and weekly schedule in one transaction, so onboarding
-- never leaves a half-made profile. Runs as the caller: the usual RLS rules apply
-- (only owners and guardians of the family can add athletes).
--
-- p_slots: [{"weekday": 1, "start_time": "16:00", "end_time": "19:00", "time_zone": "America/Los_Angeles"}, ...]

create function public.create_athlete_profile(
  p_family_id    uuid,
  p_first_name   text,
  p_birth_year   smallint,
  p_discipline   public.discipline,
  p_program_code text,
  p_level_code   text,
  p_club_name    text,
  p_club_city    text,
  p_coach_names  text[],
  p_slots        jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  new_athlete_id uuid;
begin
  insert into public.athlete
    (family_id, first_name, birth_year, discipline, program_code, level_code, club_name, club_city)
  values
    (p_family_id, btrim(p_first_name), p_birth_year, p_discipline, p_program_code, p_level_code,
     nullif(btrim(p_club_name), ''), nullif(btrim(p_club_city), ''))
  returning id into new_athlete_id;

  insert into public.coach (family_id, athlete_id, display_name)
  select p_family_id, new_athlete_id, btrim(name)
  from unnest(coalesce(p_coach_names, '{}')) as name
  where btrim(name) <> '';

  insert into public.practice_slot (family_id, athlete_id, weekday, start_time, end_time, time_zone)
  select p_family_id, new_athlete_id, s.weekday, s.start_time, s.end_time, s.time_zone
  from jsonb_to_recordset(coalesce(p_slots, '[]'::jsonb))
    as s(weekday smallint, start_time time, end_time time, time_zone text);

  return new_athlete_id;
end;
$$;

revoke all on function public.create_athlete_profile(
  uuid, text, smallint, public.discipline, text, text, text, text, text[], jsonb
) from public, anon;
grant execute on function public.create_athlete_profile(
  uuid, text, smallint, public.discipline, text, text, text, text, text[], jsonb
) to authenticated;
