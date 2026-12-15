-- Club Gymnastics levels. Source: USA Gymnastics "Junior Competition Manual, Men's Development
-- Program 2025-2028" (August 2026), Chapter 2 "Club Track Program", one of the program's
-- three tracks (Club, National, Elite).
--   Bronze   min age 6, maps to Essential Elements
--   Silver   min age 6, maps to National Level 3
--   Gold     min age 7, maps to Level 4
--   Platinum min age 8, maps to Level 5+
-- The program stays unavailable in v1.

insert into public.program_level (program_code, code, name, sort_order) values
  ('CLUB', 'bronze',   'Bronze',   1),
  ('CLUB', 'silver',   'Silver',   2),
  ('CLUB', 'gold',     'Gold',     3),
  ('CLUB', 'platinum', 'Platinum', 4);

-- Now that CLUB has levels, unavailable programs must be refused for new picks. An athlete
-- already in a program that is later retired can still be edited.
create or replace function private.check_athlete_program() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.program_code is null then
    return new;
  end if;

  if not exists (
    select 1 from public.program p
    where p.code = new.program_code and new.discipline = any (p.disciplines)
  ) then
    raise exception 'program % is not offered for %', new.program_code, new.discipline
      using errcode = '23514';
  end if;

  if (tg_op = 'INSERT' or new.program_code is distinct from old.program_code)
     and not exists (select 1 from public.program p where p.code = new.program_code and p.available)
  then
    raise exception 'program % is not available yet', new.program_code using errcode = '23514';
  end if;

  return new;
end;
$$;
