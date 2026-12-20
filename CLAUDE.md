# Gym Trax

A practice log for competitive artistic gymnasts. After practice, one coach gives the athlete
one overall rating on the athlete's phone; the family sees the history.

Sources: the PRD "Gym Trax: Artistic Gymnastics Practice Tracker (updated Dec 15)" (Google Drive)
and the "Gym Trax v1 build plan" (Claude Doc). Expo rules for this repo are in @AGENTS.md.

## v1 decisions (settled Dec 15)

- **One overall rating per practice, from one coach**, picked from the athlete's coach list.
- **Rating settings per athlete (Dec 18, alpha feedback)**: coaches give the overall color, event
  colors, or both (`athlete.show_overall`, `show_events`, at least one on); events can be hidden
  (`hidden_events`, e.g. Conditioning rolled into the overall color); `rating_style` `colors` or
  `faces` (smiley faces on the same colors, for younger athletes). Settings screen:
  `src/app/settings.tsx`, from the account menu. Read them through `ratingSettings()` in
  `src/data/athletes.ts`, which treats missing columns as the original behavior.
- **WAG event colors (added Dec 15 for the alpha)**: optional colors for Vault, Bars, Beam, Floor
  and Conditioning, each with its own coach (defaults to the overall coach) and note
  (`event_type`, `event_rating`). MAG events and clips stay out of v1.
- **Four colors, blue best**: stored as integers 4 (blue), 3 (green), 2 (yellow), 1 (red).
  Never store colors. Labels and hex values live in `src/domain/rating.ts`.
- **Parent owns the account**; each athlete is a profile under the family. Athlete logins at 13+
  arrive in v1.1 as `family_member` rows with role `athlete`.
- Coaches are typed names (`coach` table). **Coach accounts (v1.2, Dec 20)**: the family invites a
  coach (Settings → Coaches → Invite shares a 12-character code and a `gymtrax://invite/CODE`
  link); the coach signs in, accepts, and `coach.user_id` links their account. Linked coaches read
  their athletes' profile, coaches, schedule and full reports, and rate on their own phone with
  `rpc('coach_rate_practice')`: they start a report or add to one, set only their own colors
  (the overall color if no other coach gave it, events no other coach rated), for practices from
  the last 3 days, past the family's 24-hour edit lock. Parents see everything coaches write.
- Collect birth year only (no full date of birth), no photos, no injury detail. "Injured" is a
  sentiment value only.
- No locked "premium" tabs in v1 UI (App Review risk).

## Glossary

- **WAG / MAG**: Women's / Men's Artistic Gymnastics (`discipline`).
- **Program / level**: e.g. USA Gymnastics Development Program Level 1-10, Xcel Bronze-Sapphire.
  Picklists live in `program` and `program_level`, seeded by migration. Show only programs with
  `available = true`. **Club Gymnastics** (`CLUB`, the MAG equivalent of Xcel) is a placeholder:
  out of scope for v1. Its levels (Bronze, Silver, Gold, Platinum) are seeded, but the database
  refuses unavailable programs for new picks until it launches.
- **Practice slot**: a weekly scheduled practice (weekday 0 = Sunday, start/end, IANA time zone).
- **Practice entry**: one per athlete per practice; `draft` until submitted, then `final`.

## Data model (supabase/migrations)

`family` → `family_member` (user, role owner/guardian/athlete) and `athlete` → `coach`,
`practice_slot`, `practice_entry`. Every child row carries `family_id`, and composite foreign keys
keep it consistent: an entry's coach and slot must belong to the same athlete, and the athlete to
the same family.

Rules enforced in the database, not the app:
- **Access (RLS)**: members read their family's rows; owners and guardians write profiles, coaches
  and schedules; any member can write entries (as themselves); owners and guardians delete entries.
  Signed-out users see nothing. Helpers: `private.is_family_member`, `private.can_manage_family`.
- Families are created only through `rpc('create_family')` (idempotent, returns the family id).
  Clients can't insert `family` or `family_member` rows.
- `coach.user_id` is set only by `rpc('accept_coach_invite')` and cleared by `rpc('unlink_coach')`;
  clients have column grants for `display_name` and `active` only. Linked-coach reads go through
  `private.is_linked_coach(athlete_id)`; coaches never write tables directly.
- A `final` entry needs participation, and unless absent, an overall color or at least one event
  color (checked at commit by a deferred constraint trigger, so an entry and its events save in
  one transaction; tests force it with `set constraints all immediate`). A submitted overall
  color names its coach. Absent = no rating.
- A `final` entry is editable for 24 hours (`private.entry_edit_window()`), can't go back to draft.
- One entry per athlete, date and slot (`slot_id` null = unscheduled; one of those per day).
- Deleting the owner's auth user deletes the family and everything under it.
- Event colors follow their entry: same lock, WAG athletes only (`private.guard_event_rating`),
  deleted with the entry. Save an entry and its events together with `rpc('save_practice_entry')`.
- Entry ids can be generated on the phone (`expo-crypto` `randomUUID`) for the offline outbox.

New tables and functions need explicit `grant`s to `authenticated` in their migration: don't
rely on Supabase's default grants (projects can turn them off; the test runner has none).

When the schema changes: add a new migration (never edit an applied one), update
`src/lib/database.types.ts` (or regenerate with `npm run db:types`), and add pgTAP tests.

## Sign-in

- Supabase Auth with native ID tokens: `src/lib/auth.ts` gets an Apple or Google ID token on the
  device and passes it to `supabase.auth.signInWithIdToken`. Apple uses a nonce (SHA-256 hash to
  Apple, raw value to Supabase) and asks for email only.
- Apple shows on iOS only. Google shows once `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (and on iOS
  `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`) are set; `app.config.ts` adds the Google config plugin
  from the iOS client ID.
- Routes are gated in `src/app/_layout.tsx` with `Stack.Protected`. The sign-in screen asks the
  user to confirm they're a parent or guardian, 18+ (COPPA mitigation in the build plan).
- These modules need a development build (`eas build --profile development`), not Expo Go.
- Bundle ID: `com.appmaxxing.gymtrax` (iOS and Android). Public build env lives in `eas.json`.

## Onboarding (build step 4) and the two views

- After sign-in, `FamilyProvider` (`src/state/family.tsx`) loads the user's family (if any), its
  athletes, and the athletes they coach. It no longer creates a family by itself: a new account
  sees `src/app/welcome.tsx` (parent: `startFamily()` then onboarding; coach: enter an invite code
  at `coach/join`). The root layout routes to `src/app/onboarding/` while a family has no athletes.
- Two views, chosen in the account menu when an account has both: `family` (Home, log, settings)
  and `coach` (`src/app/coach/`: linked athletes, `coach/rate/[athleteId]`). `effectiveView()`
  falls back to whichever the account has. Coach rating rules: `src/domain/coach-rating.ts`.
- Three screens (athlete, coaches, schedule) fill a draft (`src/features/onboarding/draft.tsx`);
  Finish saves it all with `rpc('create_athlete_profile')`, one transaction, RLS applies.
- Times are minutes since midnight in the app (`src/domain/schedule.ts`), `HH:MM` in Postgres,
  in the device's IANA time zone. Pickers are plain JS (`TimeStepper`) to avoid native modules.
- Pure rules live in `src/domain/` with no React Native imports, tested by `npm test`
  (`node --test`, files in `tests/`). Import with the `.ts` extension there.

## Practice logging (build steps 5-6)

- Home (`src/app/index.tsx`): countdown to the next practice, a log button once today's practice
  has started (open until midnight), the practice list with color filters and sort; ＋ logs an
  extra (unscheduled) practice. Reloads on focus.
- `entry/new` (modal) works out which practice it is for with `practiceFor` (Today or Yesterday);
  if that practice already has an entry it edits it instead. `entry/[id]` is the read view,
  `entry/[id]/edit` the edit modal while the entry is editable (draft, or 24 h after submit).
- One form for both: `src/features/entry/entry-form.tsx`; rules in `src/domain/entry.ts`,
  list filters in `src/domain/history.ts`, queries in `src/data/entries.ts`.

## Notifications

- `expo-notifications` (native: needs a build). Phones register an Expo push token
  (`rpc('register_push_token')`, `src/lib/notifications.ts`) once permission is granted from the
  card on Home; sign-out removes the token.
- The database queues one row per family member in `private.notification` when a coach sends
  colors (not to that coach) or the family first submits a report; a trigger posts it to Expo's
  push service with `pg_net` after commit. The test runner stubs `net.http_post` and records
  requests in `net.test_requests`. Notification data carries `entryId`; tapping opens the report,
  and the phone that saved a report doesn't show its own alert while open.

## Layout on devices (iPhone Duo from the start)

The main test phone is an iPhone Duo: an outer display (closed; wider and shorter than other
iPhones) and an inner display (open like a book), with the status bar and camera down one side.
Sources: Apple's HIG "Designing for iPhone Duo", the technology overview "Preparing your app for
iPhone Duo" (and "Adjusting bar behavior on iPhone Duo"), and developer.apple.com/iphone-duo/prepare.
Rules for this app:
- **Safe areas on every edge, handled per side.** Bars on one edge make the content area
  asymmetric. Wrap screens in `SafeAreaView` with `left`/`right` edges (or use `FormScreen`);
  never assume left inset = right inset. Scrolling screens get
  `contentInsetAdjustmentBehavior="automatic"` (see-through iOS 26 header).
- **Header actions are native bar items**, never custom header views: `Stack.Toolbar`
  (`placement="left"`/`"right"`) with `Stack.Toolbar.Button` / `Stack.Toolbar.Menu`, an SF Symbol
  via `sf()` from `src/components/header.tsx`, and a title (it is the accessibility label and
  Android's text). On the closed Duo, and the open Duo in landscape, iOS moves bars to the side;
  custom or text-only items stay horizontal. Close/Back goes first (left: `CloseToolbar` on
  modals), then the prominent action (`variant="prominent"`). Keep text-only buttons rare and
  reserve the ellipsis symbol for overflow menus.
- **Screens with a main action put it in the header** (the entry form's Submit / Save draft), not
  in a custom bottom bar, so it stays reachable in every pose and with the keyboard up.
  (`FormScreen`'s `footer` remains for onboarding; prefer the header for new screens.)
- **Size can change at any time** (fold/unfold, rotate, Split View). Lay out with flexbox from the
  space you're given. Never read the screen size (`Dimensions.get('screen')`), never cache a size
  at module load, never branch on device model, `Platform.isPad`, idiom or orientation. If a
  layout truly needs the width, use `useWindowDimensions()` or `onLayout`, which update live.
- **Same app in every pose**: outer display = compact-width layout, inner = regular width. Keep the
  same controls reachable, in the same relative places, with small adjustments rather than a new
  layout per pose. Content is a centered column at most `READABLE_WIDTH` (640) wide: spread
  `readable` from `src/components/form.tsx` into scroll content styles. Grids: even column counts
  (they split cleanly across the fold).
- **Every orientation** (`orientation: "default"`): people prop the Duo up like a tent. Screens
  must scroll when short.
- Alerts, sheets and context menus adapt on their own: use the native ones.
- Test in Xcode 27.1+'s **iPhone Duo simulator** (open, close, rotate, fold) in every pose,
  rotated each way, and in Split View on either side:
  `npx eas-cli@latest build --profile simulator --platform ios`. Builds use EAS's latest image
  (`ios.image: "latest"`): apps built with the iOS 27.1 SDK or later are optimized for iPhone Duo
  (edge to edge, vertical bars); older SDKs leave the app boxed in.
- App Store: Duo screenshots earn the "optimized for iPhone Duo" badge; Apple's Oct 5, 2026 news
  post says submissions need Duo screenshots starting April 2027.

## Releases and over-the-air updates

- TestFlight: `npx eas-cli@latest build --profile production --platform ios`, then
  `npx eas-cli@latest submit --platform ios`. Builds use EAS channels named after their profile.
- JavaScript-only changes ship without a new build:
  `npx eas-cli@latest update --channel production --message "..."`. Installed apps download the
  update on launch and run it on the next launch.
- `runtimeVersion` follows the app version (`policy: appVersion`). An update only reaches builds
  with the same version, so **after any native change** (a new native package, a config plugin,
  app.json native settings) bump `expo.version` in app.json and make a new build; never publish
  native changes as an update.

## Commands

```bash
npm run typecheck        # tsc
npm test                 # unit tests for src/domain (Node's test runner)
npx expo lint            # set EXPO_OFFLINE=1 where api.expo.dev is blocked
npm run test:db          # migrations + pgTAP tests on a throwaway local Postgres (no Docker)
npx supabase test db     # same tests on the full local Supabase stack (needs Docker)
npx expo start           # dev server; reads public settings from .env
```

`supabase/config.jsonc` is the Supabase CLI's config: ask before changing it.

## Layout

- `src/app/` routes (Expo Router) only; `src/domain/` app rules and labels; `src/lib/` clients.
- `supabase/migrations/` schema; `supabase/tests/database/` pgTAP tests;
  `scripts/db-test/` the no-Docker test runner and its stand-in for Supabase's `auth` schema.
