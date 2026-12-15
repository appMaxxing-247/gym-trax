-- Placeholder for Club Gymnastics, the boys' (MAG) equivalent of Xcel. Out of scope for v1:
-- it is marked unavailable and has no levels yet, so it can't be picked for an athlete.
-- To launch it: add its levels to program_level and set available = true.

alter table public.program add column available boolean not null default true;
comment on column public.program.available is 'False hides the program from picklists (placeholder).';

insert into public.program (code, name, disciplines, sort_order, available) values
  ('CLUB', 'Club Gymnastics', '{MAG}', 3, false);
