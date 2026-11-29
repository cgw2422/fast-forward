# FAST FORWARD

**Small choices. Kept promises. More life.**

A mobile-first PWA for health tracking and family accountability: food, fasting,
hydration, movement, habits, vitals and photos, wrapped in a shared challenge
that the people who care about you can follow. Built to be installed on a phone
and used every day, with a real desktop layout and a light theme for when the
phone's dark mode is not what you want.

---

## What's in it

| Area | What it does |
|---|---|
| **Setup** | An eight-screen wizard on first sign-in that personalises the whole app: profile, metabolic details, goals, an evidence-based calorie estimate, which of 31 tracking modules you want, daily targets, sharing and reminders. Autosaves, resumes, and can be run again from Settings. |
| **Today** | Live dashboard — fast clock, Pop Pact streak, hydration, walking, weight, and Today's Votes. Cards appear and disappear with your tracking modules. |
| **The Fast Lane** | Presets (16:8 → 48h), custom durations, backdated starts, optional targets, extended-fast day counting, milestone history, stats and charts. No failure state. |
| **My Pacts** | Any habit, not just soda: pick or invent one, name your goblin, choose to cut it out or cut it down. Streaks, a recorded-days calendar, honest setback logging, the craving screen, and an estimated-savings calculator. As many pacts at once as you like. |
| **Hydration Station** | Custom containers, quick-add, entry history, and a reminder engine that counts from your last drink. |
| **Electrolytes** | Your own products with your own numbers. No dosing advice. |
| **Walk This Weigh** | Minutes, distance, steps, weekly chart, and a one-tap Tiny Win so a short day is never a zero. |
| **Weight** | Trend-weighted average, 7/30/90/all-time charts, neutral copy in both directions. |
| **Tiny Wins** | Identity statement, cue, habit stack, normal goal *and* minimum version per habit. Per-weekday scheduling and 30-day rep counts. |
| **Workouts** | Generic by design — each exercise declares which fields apply (sets/reps/weight/duration/distance). |
| **Timeline** | Every logged event, chronologically, as a daily health journal. |
| **Pack It Forward** | Rucking as a first-class movement type: per-session pack weight, its own weight history, Total Load, and the comparison between weight you lost and weight you now choose to carry. |
| **Forward Focus** | Progress photos with three-level privacy, before/after slider, fade and side-by-side comparison, and filtering by angle, favorite or milestone. |
| **Food** | A personal food library, saved meals and recipes with per-serving maths, meal slots, copy-yesterday, and a day view that frames the target neutrally. No external nutrition API, no subscription. |
| **Challenges** | A dated challenge anyone can create, invite into and join, with its own calorie target that overrides the personal one. Day counts everywhere; no leaderboards. |
| **Vitals** | Blood pressure with informational bands, sleep, blood glucose, ketones and tape measurements, each its own module you can switch off. |
| **Check-in & journal** | Energy, hunger, sleep, mood, stress and well-being, plus wins, struggles and a free-text journal that is never shared or summarised anywhere. |
| **Progress** | Consistency first — days logged, follow-through, check-ins — then the trends, over 7, 30 or 90 days. |
| **Reports** | Weekly and end-of-challenge summaries, downloadable as Markdown or day-by-day CSV, shareable only if you tap share, and then only the participation lines. |
| **Community** | Shared updates with reactions and comments, visible only to people you have a live relationship with. Not a social network: no public posts, no followers, no rankings. |
| **Family View** | Read-only accounts for family, scoped per module, with their own dashboard and a Cheer Me On composer. Weight and photos are never among the options. |
| **Share My Win** | Social graphics drawn on your own device — square, story or landscape, light or dark — for pact milestones, savings, streaks, challenge progress and photos. Native share sheet where supported, download everywhere else. |
| **Start Over** | Re-run setup without losing anything, or erase your tracking data entirely and begin again, with your account, connections and challenge membership intact. |
| **Administration** | Accounts, invitations, challenges and instance health — deliberately separate from data access. An administrator gains no visibility of anyone's health information. |
| **Reminders** | Web push with Nag Levels 1–5, four personalities, quiet hours, habit-stack triggers, an evening recap, and per-category switches for food, weigh-in, check-in, weekly photo, weekly report and challenge milestones. |

---

## Family accounts and privacy

Family members get their own login and a read-only view of exactly what you
choose to share.

**Setup decides what the app is.** The wizard's module choices are not a
cosmetic preference: they drive the dashboard cards, the Log hub, the quick-log
buttons, which reminders can fire, which charts and report lines appear, and
which questions the daily check-in asks. Switching a module off hides the
feature and keeps every row already logged.

**Capabilities, not account types.** An account carries three independent
booleans:

| Capability | Means |
|---|---|
| `isParticipant` | Tracks their own health data. Can be granted later. |
| `isAdmin` | Manages accounts, invitations and challenges. Grants no data access. |
| `isActive` | Can sign in at all. Deactivating ends every session immediately. |

They are independent on purpose. A supporter who decides to start tracking
becomes a participant in place — same account, same relationships, nothing
re-invited. An administrator is not thereby allowed to read anyone's weight.

Four things stay separate and are checked separately: what an account *can* do,
whether it administers the instance, which challenges it belongs to, and what
each relationship shares.

**How read-only is enforced.** `getContext()`, which every tracking page and
every health mutation already went through, requires `isParticipant`. That
single gate is why every mutation route is safe rather than each repeating a
check that one could later forget. `requireAdmin()` is a separate gate, and it
answers `404` rather than `403` so the admin surface does not announce itself.

**Module permissions.** Each relationship carries a per-module grant (Pop Pact,
Weight, Rucking, Photos, Timeline, and so on). Anything not granted is absent
from the API response — not hidden in the client.

**Photo privacy.** Three levels, not a boolean:

- `OWNER_ONLY` — you alone
- `ADULTS` — you and adult viewers
- `FAMILY` — everyone you share with

Photos are stored in private object storage and served only by
`/api/photos/[id]/file`, which re-checks the signed-in user, the relationship,
the role, the visibility level and the module grant on **every request**.
Unauthorized requests get `404`, never `403`, so a restricted photo is
indistinguishable from one that never existed — no thumbnail, no metadata, no
filename, no placeholder, no count.

**What a supporter can do:** send encouragement, and react or comment on an
update someone chose to share with them. That is the entire write surface, and
it only ever reaches a participant they are actually linked to.

**Invitations.** One system for everything — family view, challenges and
administration. A code is hashed before storage, single-use, expires in 14
days, and is shown exactly once at creation; acceptance grants precisely the
modules the invitation names and nothing more. Losing a link means sending a
new one, which is the point.

### Photo storage

Bytes never go in Postgres. The driver is selected by `FF_STORAGE_DRIVER`:

- **`volume`** (default) — writes to a mounted disk. On Railway, add a Volume to
  the service and mount it at `/data`. **Do this before uploading photos**: without
  a volume the files land on the container's ephemeral disk and vanish on the
  next deploy.
- **`s3`** — any S3-compatible bucket (Cloudflare R2, AWS S3, Backblaze). Set
  `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, optionally `S3_REGION`
  and `S3_ENDPOINT`, then `npm install @aws-sdk/client-s3`. The SDK is loaded
  dynamically so volume installs never pull it in.

Photos are downscaled to 1600px in the browser before upload, so a 5 MB phone
photo arrives as a few hundred KB.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · Prisma · PostgreSQL · Recharts · web-push

Single deployable Railway service. The reminder scheduler runs in-process.

---

## Deploying to Railway

**The app configures itself.** On first boot it generates its own push keypair
and session signing secret and stores them in the database, so the only
variable you have to set is `DATABASE_URL`. No terminal required — the whole
deploy can be done from a phone browser.

**1. Create the project**

Railway → *New Project* → *Deploy from GitHub repo* → pick this repo.
Under *Settings → Source*, set the branch you want to deploy.

**2. Add PostgreSQL**

*New → Database → PostgreSQL* in the same project.

**3. Point the app at the database**

On the app service, *Variables* → add:

```
DATABASE_URL = ${{Postgres.DATABASE_URL}}
```

**4. Generate a domain**

*Settings → Networking → Generate Domain*.

That's it. `npm run start` syncs the schema and boots. Visit `/signup` to
create your account — water containers, fasting presets, starter Tiny Wins and
the Pop Pact are all seeded automatically.

### Optional variables

| Variable | Why you'd set it |
|---|---|
| `VAPID_SUBJECT` | `mailto:you@example.com` — the contact address on your push messages |
| `SESSION_SECRET` | Supply your own signing secret instead of the generated one |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Supply your own push keys (`npm run genkeys`) |
| `ENABLE_IN_PROCESS_CRON` | `false` to run reminders from Railway Cron instead |
| `CRON_SECRET` | Required if you use the external cron endpoint |

Generated secrets live in the `AppConfig` table and persist across redeploys,
so you stay signed in and your push subscriptions keep working. Setting the
matching environment variable always overrides the stored value.

Seeding from a terminal, if you ever want to:

```bash
SEED_EMAIL=you@example.com SEED_PASSWORD=... SEED_NAME=... npm run db:seed
```

## Install it on your phone

**iPhone** — open the URL in Safari → Share → **Add to Home Screen**.
This step is required: iOS only delivers push notifications to an installed PWA,
never to a Safari tab.

**Android** — Chrome will offer *Install app*, or use the ⋮ menu.

Then open the app and tap **Enable Reminders** in Settings → Notifications.
The permission prompt only appears on that explicit tap.

---

## How the water reminder engine works

Eligibility is computed from your **last logged drink**, never from a timer tick:

```
last water 1:45 PM + 60-minute interval  →  next reminder 2:45 PM
```

A cron pass at 2:00 PM stays silent. On top of that:

- an idle guard suppresses a nudge if you drank recently
- reaching your goal stops reminders for the rest of the day
- quiet hours and the active window are both respected
- every send is deduped per day, so overlapping ticks can't double-notify

These rules are covered by `tests/reminders.test.ts`.

## Tests

```bash
npm run test           # reminders, food, progress, energy, pact maths, authorization
npm run test:authz     # authorization units only (needs DATABASE_URL)
npm run test:http      # authorization over HTTP (see below)
```

`npm run test` runs 191 checks; only the authorization suite touches a database.

The HTTP suite needs a server on a **throwaway database**, because it creates
its own accounts and the first one bootstraps as administrator — the same path
a fresh install takes:

```bash
createdb ff_test
DATABASE_URL=postgresql://localhost/ff_test RATE_LIMIT_DISABLED=1 npm start &
BASE_URL=http://localhost:3000 npm run test:http
```

(`RATE_LIMIT_DISABLED=1` is honoured only when `DATABASE_URL` points at
localhost, so it cannot weaken the deployed service.)

Authorization is treated as a security requirement, not an optional extra. The
106 HTTP checks prove that a supporter cannot start a fast or log water, food,
weight, walks, rucks, vitals, habits, workouts, pacts or check-ins; cannot change
tracking preferences, notification settings or module toggles, though they can
rename their own account; cannot export data, download a report or reorder a
dashboard they do not have. They prove that a `FAMILY_VIEWER` cannot reach
`ADULTS` or `OWNER_ONLY` photos even by guessing an id, that an `ADULT_VIEWER`
cannot reach `OWNER_ONLY`, and that an **administrator inherits no access to
either**. They prove that an outsider cannot react to, comment on or delete a
community update, cannot change or even confirm the existence of someone else's
challenge or pact, and that one participant cannot touch another's
relationships, messages or photos. They prove that weight and photo grants
cannot be created, that a stale grant is ignored, and that a reset wipes only
the requesting account while leaving everyone else's data, the relationship
and the challenge intact. Restricted resources answer `404`, never `403`.

### Running the scheduler externally instead

Set `ENABLE_IN_PROCESS_CRON=false` and point Railway Cron at:

```
GET /api/cron/tick?secret=$CRON_SECRET
```

Every 5 minutes is a good cadence. The endpoint is idempotent.

---

## Local development

```bash
npm install
cp .env.example .env      # fill in DATABASE_URL and SESSION_SECRET
npm run genkeys >> .env   # optional, for push
npm run db:push
npm run db:seed           # creates the first participant + administrator
npm run dev
```

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Generate the Prisma client and build |
| `npm run start` | Apply migrations, then start (Railway's start command) |
| `npm run test` | Reminders, food maths, progress maths, energy maths, authorization units |
| `npm run test:http` | Authorization over HTTP, against a throwaway database |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:push` | Push the schema |
| `npm run db:seed` | Seed the first participant + administrator |
| `npm run test:energy` | The calorie estimate and its safety rules |
| `npm run test:pact` | Pact savings, streaks and milestones |
| `npm run genkeys` | Generate VAPID keys |

---

## A note on scope

Fast Forward is a **tracker**. It records what you tell it and shows it back to
you. It does not diagnose, prescribe, recommend electrolyte doses, or write
refeeding plans — and it never encourages continuing a fast. Extended fasts
surface a notice recommending medical supervision, and you can end any fast at
any moment without the app treating it as a failure.

Blood pressure readings get informational bands and a suggestion to talk to a
clinician; they never name a condition or mention medication. Fast milestones
stop at the target you set, so the app never celebrates an hour you did not
choose. Achievements are earned by showing up — days logged, check-ins written
— never by eating less, weighing less or fasting longer. Reports lead with
consistency, and sharing one posts only how consistently you showed up, never
your weight, calories or fasting times.

There are no leaderboards. Three people in the same challenge see each other's
day count and whatever each has chosen to share, and nothing ranks them.

## Weight and progress photos are private. Full stop.

No account can see another account's weight, body measurements or progress
photos. Not a supporter, not a family member, not a challenge member, not an
administrator. There is no toggle, because there is nothing to toggle.

This is enforced in one place — `PRIVATE_FOREVER_MODULES` in `src/lib/authz.ts`
— and enforced by removal rather than by checking:

- Those modules are **not in** `ALL_FAMILY_MODULES`, so the sharing UI cannot
  offer them and the API rejects them as invalid input.
- `resolveAccess` **strips them from every scope it builds**, so a grant row
  left over from before the rule has no effect.
- A viewer's photo visibility set is **empty**, and `canSeePhoto` returns true
  only for the owner, so `/api/photos/[id]/file` 404s for everyone else.
- The family snapshot does not query weight or photos at all — there is no
  data for a page to render by mistake.
- The migration switches existing grants off, so the stored state agrees with
  the rule instead of merely being overridden by it.

What supporters *can* see is what someone chose to share: challenge
participation and day count, pact streaks, goblin progression, estimated
savings, habits, activity, and personal updates.

Sharing a win **outside** Fast Forward is different, and entirely the owner's
call. The Share My Win studio draws graphics in the browser from data already
on screen; it never uploads a photo, never mints a public URL, and never
changes what anyone inside the app can see. Weight is excluded from every
graphic unless the person ticks the box for that one export.

## The calorie estimate

`src/lib/energy.ts` holds every number and every safety rule, as pure
functions with no database behind them, so they can be unit tested
(`npm run test:energy`, 43 checks) and run live in the browser as someone
types.

Resting energy comes from Mifflin-St Jeor, multiplied by an activity factor
for an estimate of daily expenditure. Any deficit is taken from there, through
three guards applied in order and each explained on screen:

1. The weekly rate is capped at ~1 lb (0.9 kg).
2. The deficit may not exceed a quarter of maintenance.
3. Absolute floors of 1,200 kcal (female) and 1,500 kcal (male).

The estimate is **withheld entirely** — not guessed — when age, height, weight
or the metabolic sex term is missing, and for anyone under 18 or pregnant or
breastfeeding, who are pointed to a clinician instead. A goal that cannot fit
the time asked for is answered with a longer timeline, never a lower target,
and the explanation states outright that fasting is not a way to hit a calorie
number.

A target is never lowered automatically. When someone's weight moves far
enough that a calculated estimate has drifted, the goals screen *offers* a
recalculation and waits to be accepted. A number from a clinician is never
recalculated at all.

## Database migrations

Production began life with `prisma db push` and had no migration history, so
`prisma/migrations/0_baseline` describes that existing shape. On start,
`scripts/start.js` detects a populated database without history, marks the
baseline as applied, and then runs only the genuinely new migrations. A fresh
database skips the detection and applies everything in order.

Every migration in the upgrade is additive: no `DROP`, no `TRUNCATE`, no
`DELETE`. Rolling back therefore means redeploying the previous commit — the
added tables and columns are inert to older code. Verify your database backups
before deploying; this repository cannot do that for you.
