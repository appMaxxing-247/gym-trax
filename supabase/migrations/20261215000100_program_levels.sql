-- Program and level picklists, starting with USA Gymnastics Development Program and Xcel.
-- Lives in a migration (not seed.sql) because production needs it too.
-- Check these against the current USA Gymnastics rules before the pilot.

insert into public.program (code, name, disciplines, sort_order) values
  ('USAG_DP',   'USA Gymnastics Development Program', '{WAG,MAG}', 1),
  ('USAG_XCEL', 'USA Gymnastics Xcel',                '{WAG}',     2);

insert into public.program_level (program_code, code, name, sort_order)
select 'USAG_DP', n::text, 'Level ' || n, n
from generate_series(1, 10) as n;

insert into public.program_level (program_code, code, name, sort_order) values
  ('USAG_XCEL', 'bronze',   'Bronze',   1),
  ('USAG_XCEL', 'silver',   'Silver',   2),
  ('USAG_XCEL', 'gold',     'Gold',     3),
  ('USAG_XCEL', 'platinum', 'Platinum', 4),
  ('USAG_XCEL', 'diamond',  'Diamond',  5),
  ('USAG_XCEL', 'sapphire', 'Sapphire', 6);
