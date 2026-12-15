# Gym Trax

Artistic gymnastics practice tracker. Expo (React Native, TypeScript) app on a Supabase backend.
See `CLAUDE.md` for the v1 decisions, data model and access rules.

## Setup

1. `npm install`
2. Create a Supabase project, then link it and push the schema:
   `npx supabase login && npx supabase link --project-ref <ref> && npx supabase db push --remote`
3. Public settings (Supabase URL and publishable key, Google client IDs) are in `.env`. Put local overrides in `.env.local`.
4. `npx expo start`

## Tests

- `npm run test:db` runs the migrations and pgTAP tests on a throwaway Postgres (needs Postgres
  and pgTAP installed locally, no Docker).
- `npx supabase test db` runs them on the full local Supabase stack (needs Docker).
- `npm run typecheck` and `npx expo lint` for the app.
