-- Minimal stand-in for the parts of a Supabase database the migrations and tests use,
-- so they can run on plain Postgres without Docker. `supabase test db` doesn't need this.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;

-- No default grants on new tables or functions: migrations must grant what the app needs,
-- which also covers Supabase projects that do not expose new tables automatically.
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);

-- Same lookup order as Supabase's auth.uid().
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

-- pg_net stand-in: records push requests instead of sending them (tests read net.test_requests).
create schema net;
create table net.test_requests (id bigserial primary key, url text, body jsonb, headers jsonb);
create function net.http_post(
  url text,
  body jsonb default '{}'::jsonb,
  params jsonb default '{}'::jsonb,
  headers jsonb default '{"Content-Type": "application/json"}'::jsonb,
  timeout_milliseconds integer default 5000
) returns bigint language sql as $$
  insert into net.test_requests (url, body, headers) values (url, body, headers) returning id
$$;
