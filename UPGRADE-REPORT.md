# Fast Forward — Platform Upgrade Report

**Branch:** `claude/fast-forward-pwa-vg6063` → merged fast-forward into `main`
**Head commit:** `48407a7`
**Scope:** 18 commits, 146 files, +15,786 / −593 lines

---

## 1. What was implemented

### Personalised first-time setup

An eight-screen wizard that runs the first time anyone signs in, and for every
existing account that has not been through this version — with their current
answers already filled in, never overwritten.

1. **Welcome** — profile picture, what to call them, and whether they are here
   to track, to support, or both. Supporters get a three-screen path that skips
   health setup entirely.
2. **About you** — year of birth, height, weight, activity level, units, and
   the sex term the energy equation needs, which is skippable and explained as
   a calculation input rather than a question about identity.
3. **Goals** — ten to choose from, multi-select. Choosing weight loss opens
   starting weight, goal weight, an optional target date and a pace, with the
   total spelled out and the 90-day challenge kept visibly separate from the
   long-term goal.
4. **Calories** — the estimate, in full (see below).
5. **What to track** — 31 modules in five groups, every one optional.
6. **Daily targets** — only the ones their modules make relevant, with
   suggestions derived from their weight.
7. **Sharing and reminders** — nine granular sharing switches, all off by
   default; reminder time and quiet hours; any invitation waiting for them, with
   one tap to accept; and an option to invite a supporter there and then.
8. **Summary** — everything they chose, then **Finish setup**.

Progress autosaves on a debounce, so leaving mid-question loses nothing, and
the wizard resumes exactly where it stopped. Completion is written **last**:
if any step of applying the answers fails, the draft survives and they are not
dropped into a half-configured app that believes it is finished. Setup can be
re-run from **Profile → Run setup again**.

### The calorie recommendation

Resting energy from Mifflin-St Jeor, scaled by activity level for daily
expenditure, with the deficit taken from there. The screen shows resting
energy, maintenance, the suggested target, the weekly change it implies, and
how it was worked out.

Three guards apply in order, each explained on screen when it bites: the
weekly rate is capped at about 1 lb, the deficit may not exceed a quarter of
maintenance, and absolute floors hold at 1,200 kcal (female) and 1,500 kcal
(male). No number at all is offered when age, height, weight or the metabolic
sex term is missing, or for anyone under 18 or pregnant or breastfeeding —
they are pointed to a clinician and can still set their own target. A goal
that will not fit the time asked for is answered with a longer timeline, never
a lower target, and the explanation states that fasting is not a way to hit a
calorie number.

Four ways to finish: accept the estimate, type your own (the 1,600 the
challenge suggests, for instance), use one from a healthcare professional, or
skip calorie tracking altogether. **Targets are never lowered automatically** —
drift surfaces as an offer on the goals screen that waits to be accepted, and
a clinician's number is never recalculated at all.

### Tracking modules, and making them mean something

31 modules across Nutrition, Body progress, Fitness & activity, Health &
wellness and Personal development — including the macros as separate switches,
resting heart rate, mood, energy, journaling, prayer and Bible reading.

The choice is enforced, not decorative. It controls the dashboard cards, the
Log hub, the quick-log buttons, which reminders may fire, the progress charts,
the report lines, and which questions the daily check-in asks. Switching a
module off hides the feature everywhere and keeps every row already logged.

### Accounts and roles
Permanent account types are gone. An account now carries three independent,
changeable capabilities:

| Capability | Meaning |
|---|---|
| `isParticipant` | Tracks their own health data |
| `isAdmin` | Manages accounts, invitations and challenges — **no data access** |
| `isActive` | Can sign in; switching it off ends every session immediately |

A supporter who decides to start tracking is upgraded **in place** — same
account, same relationships, nothing re-invited. This is verified end to end.

Four concerns are checked separately and never imply one another: what an
account can do, whether it administers the instance, which challenges it
belongs to, and what each relationship shares.

### Administration dashboard (`/admin`)
Accounts, invitations, challenges and instance health. An administrator can
deactivate, promote, convert and issue a password-reset link — and gains no
visibility of anyone's health information, which is covered by tests.

### Challenges
Create, invite, join, leave, pause; per-participant calorie and protein goals
that override personal ones; day counts and days-remaining throughout. No
leaderboards and no competitive ranking of any kind.

### Food and calories
A personal food library, saved meals and recipes with per-serving maths, meal
slots, favourites, copy-a-previous-day, sharing a food into someone else's
library, and day totals. No external nutrition API and no paid service.
Nutrition is denormalised onto each log entry, so editing a library item never
rewrites history. Calorie framing is neutral: "X left today" or "X over
target", never praise for eating less.

### Vitals and additional tracking
Blood pressure (informational bands, never a diagnosis or medication advice),
sleep, blood glucose, ketones and tape measurements — each its own module.

### Check-in and journal
Energy, hunger, sleep, mood, stress, well-being, plus wins, struggles and a
free-text journal. **The journal and symptoms are deliberately excluded from
the timeline**, because the timeline is shareable and the journal is not.

### Community
Shared updates with reactions and comments, visible only to people you have a
live relationship with, narrowed further by each post's own visibility. No
public posts, no followers, no rankings.

### Progress and reports
A consistency-first progress page (days logged, habit follow-through,
check-ins) over 7/30/90 days, then the trends. Weekly and end-of-challenge
reports download as Markdown or day-by-day CSV. Sharing a report posts only
the participation lines — never weight, calories or fasting times.

### Progress photos
Challenge day labels, an alignment guide that ghosts your last photo of the
same angle behind the new one, and a collage built entirely in your browser
(no image leaves the device to make it).

### Dashboard and navigation
Today is now a registry of cards you can reorder and hide (`/settings/dashboard`),
with new cards for the challenge day, food and vitals. Navigation is
Today / Log / Progress / Community / Profile, with a three-tab supporter
variant and a real desktop sidebar from `lg` up.

### Light theme
Every palette colour resolves through a CSS variable, applied server-side so
the first paint is already correct. Chosen in Settings → Units & appearance and
stored on the account, so it follows you between devices.

### Notifications
Six new categories actually fire now — food log, weigh-in, check-in, weekly
photo, weekly report and challenge milestones — each skipped automatically when
the thing has already been done, and each independently switchable.

### Data and privacy
Export covers every module (JSON for everything, CSV per table). Account
deletion requires a typed confirmation and your password, refuses to strand the
last administrator, and removes photo bytes from storage after the row is gone.

---

## 2. Existing functionality preserved

Nothing was removed. Fasting, the Pop Pact, Hydration Station, Walk This Weigh,
weight, Tiny Wins, workouts, rucking, Forward Focus, the timeline,
achievements, family messages and the reminder engine all work as before. The
Fast Forward branding, copy and dark-first look are unchanged.

Two deliberate relocations, both with redirects so old links keep working:

- `/more` → `/profile`
- `/family` → `/people`

---

## 3. Database changes

**Migration history was introduced over a database that had none.** Production
was created with `prisma db push`, so `prisma/migrations/0_baseline` describes
that existing shape; `scripts/start.js` detects a populated database without
history, marks the baseline applied, then runs only the genuinely new
migrations. A fresh database applies everything in order and ends with 62
tables.

**Two new migrations, both strictly additive.** Verified mechanically: zero
`DROP TABLE`, `DROP COLUMN`, `DROP TYPE`, `DROP CONSTRAINT`, `TRUNCATE` or
`DELETE FROM` statements.

New models (18): `FoodItem`, `FoodLogEntry`, `SavedMeal`, `SavedMealItem`,
`Recipe`, `RecipeIngredient`, `Challenge`, `ChallengeParticipant`,
`BloodPressureEntry`, `SleepEntry`, `GlucoseEntry`, `KetoneEntry`,
`ParticipantUpdate`, `Reaction`, `Comment`, `Invitation`, `PasswordResetToken`,
`DashboardCard`.

Three data backfills, each conservative:

1. `isParticipant = false` for existing `VIEWER` accounts. The column defaults
   to `true`, which would otherwise have silently promoted every read-only
   viewer into a participant. **No permission is widened by this migration.**
2. The longest-standing owner becomes the first administrator, otherwise the
   instance deploys with no way to reach the admin screens.
3. The food module is switched on for existing accounts. This is a personal
   tracking toggle, not a sharing permission: it exposes nothing to anyone, and
   it can be switched off again in Settings → What I track.

**Verified on throwaway copies of the production shape:** an existing database
baselines and upgrades with every account, relationship and entry intact,
capabilities land correctly (owner → participant + admin, viewers → neither), a
fresh database builds all 62 tables, and both finish with **zero schema drift**
against the Prisma schema.

**Rollback strategy.** Because every statement is additive, rolling back means
redeploying the previous commit — the added tables and columns are inert to
older code, and no data is lost by leaving them in place. There is no
down-migration to run. **I cannot verify your Railway backups; please confirm a
recent backup exists before the deploy finishes rolling out.**

---

## 4. New pages

| Route | What it is |
|---|---|
| `/log` | Module-aware hub of everything you can record |
| `/progress` | Consistency and trend charts over 7/30/90 days |
| `/reports` | Weekly and end-of-challenge reports, downloadable |
| `/community` | Shared updates, reactions, comments |
| `/profile` | Account hub (replaces `/more`, works for supporters too) |
| `/people` | Supporter dashboard inside the app shell (replaces `/family`) |
| `/food`, `/food/library` | Day view; library, saved meals, recipes |
| `/vitals` | Blood pressure, sleep, glucose, ketones, measurements |
| `/challenges`, `/challenges/new`, `/challenges/[id]` | Challenge management |
| `/admin` | Administration dashboard |
| `/invitations` | Accept or decline invitations sent to your account |
| `/settings/dashboard` | Reorder and hide dashboard cards |
| `/welcome` | The setup wizard (also `/welcome?again=1` to re-run it) |

Plus `error.tsx` and `not-found.tsx` boundaries so a failure keeps you inside
the app instead of showing a blank screen.

---

## 5. Security improvements

- **One invitation system.** Codes are hashed before storage, single-use, 14-day
  expiry, shown exactly once. Previously two parallel systems existed and the
  family-invite path was silently broken at signup.
- **Capability gate at one chokepoint.** `getContext()` requires
  `isParticipant`; `requireAdmin()` is separate and answers `404`, never `403`.
- **404, not 403, for restricted resources** — including challenges, where a
  non-member previously got a 403 that confirmed the challenge existed.
- **Rate limiting** on signup, login, password reset and account deletion.
- **Password reset without a paid email service**: hashed, single-use,
  60-minute tokens; an administrator generates and delivers the link. All
  sessions are destroyed on a successful reset.
- **Deactivating an account** deletes its sessions immediately.
- **Photos** keep three-level visibility, are served only through an
  authenticated route that re-checks everything on every request, and an
  administrator inherits no access to them.
- **The journal is never shared** — not on the timeline, not in reports, not in
  the community feed.
- **Account deletion** needs a typed confirmation plus the password and refuses
  to remove the last administrator.

---

## 6. Testing

| Suite | Result |
|---|---|
| `npm run typecheck` | clean |
| `npx next lint` | no warnings or errors |
| `npx prisma validate` | valid |
| `npx next build` | compiles |
| `tests/reminders.test.ts` | 20 checks pass |
| `tests/food.test.ts` | 17 checks pass |
| `tests/progress.test.ts` | 15 checks pass (new) |
| `tests/authz.test.ts` | 31 checks pass |
| `tests/energy.test.ts` | 43 checks pass (new) |
| `tests/authz-http.test.ts` | **85 checks pass** (was 39) |

Beyond the suites, exercised against a running server with a real browser:

- All 40 app routes load with no JS errors, no 4xx/5xx, no broken text.
- Supporters are redirected away from every participant page and can reach
  People, Community and Profile.
- Dashboard reordering and hiding persist and change what Today renders.
- Photo upload, the alignment guide, day labels and the collage download.
- The full onboarding chain: admin invites a participant → they sign up → they
  land on Today and can log food; a participant invites a supporter → they sign
  up → they land on People and see the participant.
- A supporter invited to participate accepts in-app, becomes a participant, and
  keeps the relationship they already had.
- The reminder tick sends food, weigh-in and check-in reminders to someone who
  has not logged, and sends nothing to someone who has.
- Account deletion: wrong password → 403, wrong confirmation → 422, correct →
  account gone and the session dead.
- Light and dark themes on Today, Progress and Settings.
- The whole setup wizard, both paths: a participant through all eight screens,
  a supporter through three.
- Leaving setup mid-question, closing the browser, signing in again, and
  finding the answer still there on the screen where it was typed.
- Ticking “I am under 18” and “I am pregnant or breastfeeding” removes the
  suggested number, explains why, and still offers a manual target.
- After setup: the modules switched off are gone from Today, the Log hub and
  the check-in, and the ones switched on are present.

### Bugs this testing found and fixed

1. **The schema had drifted ahead of the migrations.** Six enum values, the
   journal fields, ten reminder switches and three goal columns existed only in
   the Prisma schema. A deploy would have started against a database missing
   them. (Caught by running the real start script against a production-shaped
   copy.)
2. **Every family invite was broken at signup** — two invitation systems, one
   writing, the other reading.
3. **Invitations lost the sharing role**, silently downgrading an adult viewer
   to a family viewer.
4. **A fresh install could not create its first account**, and the
   administrator's "open registration" toggle did nothing.
5. **Habit follow-through could exceed 100%** (it read 440%) by counting
   completions on unscheduled days and before a habit existed.
6. **Accounts created before a module existed never got a settings row** for
   it, so the module was invisible and unswitchable.
7. **The admin dashboard claimed photo storage was persistent** whenever the
   path began with `/data` — true on Railway whether or not a Volume is
   attached, which is exactly the case where photos are lost.
8. **A non-member probing a challenge got a 403**, confirming it existed.
9. **Setup marked itself complete before applying the answers**, so a failure
   part-way through left an account that believed it was configured and was
   not. Completion is now the last write.
10. **Sharing switches mapped to module names that do not exist**, which threw
    on finishing setup; they now map to the real `FamilyModule` values.

---

## 7. Deployment status

Pushed to `main` (`13125f3..c2db9b9`), which is the branch Railway auto-deploys
from. On boot, `scripts/start.js` baselines the existing database, applies both
migrations, and starts the server.

**I could not verify the live deployment.** I have no Railway credentials and
no API access, and the production hostname is not in this repository
(`APP_URL` is still `http://localhost:3000`). Please confirm after the deploy:

1. The Railway deploy log shows `existing database detected without migration
   history — baselining`, then both migrations applying.
2. `GET /api/health` returns `{"ok":true}`.
3. Sign in, open **Profile → Administration → Instance**, and check the
   **Photo storage** panel. It now reports honestly whether a Volume is really
   mounted.

### Production URL

I do not have it. It was never supplied to this session and is not recorded in
the repository.

---

## 8. Remaining limitations and blockers

| Item | Status |
|---|---|
| **Live deployment verification** | Blocked — no Railway credentials, no production URL. |
| **Railway backup availability** | Blocked — I cannot inspect your Railway project. Confirm before relying on the rollback plan. |
| **`/data` volume** | Unverified from here. The admin Instance tab now tells you the truth on the live service; if it says *No*, add a Volume mounted at `/data` **before** anyone uploads photos. |
| **Push notifications** | Code paths proven against the database; no real device was subscribed, so delivery through a browser push service is untested. |
| **Email** | None, by design. Password resets are administrator-generated links. |
| **Rate limiting** | In-memory and per-instance. Correct for one Railway service; weaker if you ever scale out. |
| **Workout templates** | The `WorkoutTemplate` / `WorkoutTemplateExercise` tables remain unused. Workouts themselves work; templates were not in scope and I did not want to ship a half-feature. |
| **`FamilyInvite` table** | Now unused but deliberately **not dropped** — no destructive migrations. |
| **Dashboard reordering** | Up/down buttons rather than drag-and-drop. More reliable on touch, and accessible by keyboard. |

---

## 9. Decisions I made independently

1. **Capabilities over account types.** The old `accountType` column is retained
   and deprecated rather than dropped, so nothing is destroyed and old rows
   still read correctly.
2. **Redirect supporters, don't error them.** A supporter who types a tracking
   URL goes to their own surface; the API still answers 403.
3. **Light theme through CSS variables**, rather than rewriting ~400 utility
   classes. One file defines both themes.
4. **Reordering by buttons, not drag-and-drop** — see above.
5. **Collage built in the browser** so no photo is uploaded anywhere to make one.
6. **Fast milestones stop at your own target.** Celebrating hour 96 when nobody
   asked for it is encouragement to fast longer, which is not the app's place.
7. **Achievements for participation only** — days logged, check-ins written.
   Nothing unlocks for eating less, weighing less or fasting longer.
8. **The food module is switched on for existing accounts** by migration. It is
   a personal toggle, not a sharing permission, and is reversible in Settings.
9. **A test-only rate-limit bypass** that is honoured solely when `DATABASE_URL`
   points at localhost, so setting it on Railway by mistake changes nothing.
10. **The first account on an empty instance becomes the administrator.**
    Otherwise a fresh install has no way in.
11. **Pending invitations cannot be re-displayed.** Codes are hashed; losing a
    link means sending a new one. That is the security property working.
12. **Challenge day is visible to supporters** without a module permission. It
    is common knowledge among everyone in the challenge.
13. **Prayer and Bible reading are modules that create habits.** Switching
    either on seeds a habit in Tiny Wins rather than building a parallel
    tracking system beside the one that already works.
14. **Resting heart rate is stored as a measurement**, so it inherits the
    existing history and charts, but it has its own module and its own screen.
15. **Setup applies sharing to every current relationship at once**, which is
    the only sensible reading of a single switch at setup time. Per-person
    control stays where it was, in Settings, and the wizard says so.
16. **Macros are separate modules.** Someone can count protein without being
    shown carbs, fat, fibre and sodium they never asked for.

---

## 10. Inviting your dad, his wife, and supporters

You are the administrator (the longest-standing account was promoted by the
migration).

### Someone who will track their own data (your dad, his wife)

1. **Profile → Administration → Invites → Create invitation**
2. Kind: **Participant**. Enter their name, and their email if you have it.
3. **Copy link** — it is shown **once**. Send it however you like (text,
   WhatsApp, email).
4. They open it, set a password, and land on their own Today screen.

If the email you enter already has an account, no link is produced: the
invitation appears inside their app under **Profile → Invitations**, and
accepting it turns that account into a participant without disturbing anything
they already have.

### Someone who will cheer you on (friends, family)

Either route works:

- **From your own settings:** Profile → *Who can see my data* → **Invite family
  member**, pick Adult viewer or Family viewer, copy the link.
- **From administration:** Create invitation, kind **Supporter**.

Then choose what each person sees: Profile → *Who can see my data* → tap them →
switch modules on one at a time. **Nothing is shared until you switch it on.**
Photos have their own three levels per photo, independent of the module
grants.

### Notes

- Invitations expire in 14 days and work exactly once.
- Revoke a pending invitation any time from the same screen.
- Registration stays invitation-only unless you deliberately open it in
  Administration → Instance. Leave it off.

---

## 11. Creating the 90-day challenge

1. **Profile → Challenges → New challenge** (or `/challenges/new`).
2. The name defaults to **90-Day Challenge** and the length to **90 days** —
   pick the start date you want; 30 and 60 day presets are also there.
3. Set the shared calorie target. It defaults to **1,600**, and it overrides
   each person's personal goal while they are in the challenge.
4. Create it. You are enrolled automatically.
5. **Invite the others into it.** On the challenge page, use **Invite** — this
   issues an invitation that joins the challenge on acceptance. For someone who
   already has an account, it appears in their app under Invitations.
6. Each participant can set their **own** calorie and protein goals for the
   challenge from the challenge page if 1,600 is not right for them. Different
   people, different bodies, different targets.

Once it is running, everyone sees "Day *n* of 90" on Today, in their Log, on
photos and in reports. The end-of-challenge report builds itself as you go and
is available from day one under **Progress → Reports → Challenge**.

---

## 12. What to check first after the deploy

1. `GET /api/health` → `{"ok":true}`.
2. Sign in. Today should show the challenge card once you create one, plus Food.
3. **Profile → Administration → Instance → Photo storage.** If *Persistent*
   reads **No**, add a Railway Volume mounted at `/data` and redeploy **before**
   anyone uploads a photo.
4. Confirm your dad's and his wife's accounts exist, are listed as Supporters
   (they were read-only viewers before), and invite them to participate when
   they are ready.
5. You will be taken through setup on your next sign-in — your existing name,
   units, goals and module choices are already filled in, so it is mostly
   confirming and choosing a calorie target.
