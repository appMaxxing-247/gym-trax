-- Grant signed-in users the table access the app needs, explicitly. Earlier migrations relied
-- on Supabase's default grants, which projects can turn off ("expose new tables
-- automatically"); without them every read failed with "permission denied".
-- Row Level Security still decides which rows each user sees.

grant usage on schema public to authenticated;

-- Reference lists and the family itself: read-only (families are made by create_family()).
grant select on public.program, public.program_level, public.family, public.family_member
  to authenticated;

-- Profile data and practice log.
grant select, insert, update, delete
  on public.athlete, public.coach, public.practice_slot, public.practice_entry
  to authenticated;

-- Signed-out users get nothing.
revoke all on all tables in schema public from anon;
