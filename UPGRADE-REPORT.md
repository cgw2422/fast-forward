# Fast Forward — Platform Upgrade Report

**Branch:** `claude/fast-forward-pwa-vg6063` → merged fast-forward into `main`
**Head commit:** `d9222cd`
**Scope:** 21 commits, 174 files, +20,495 / −1,276 lines

---

## 1. What was implemented

### Weight and progress photos are private — no exceptions

This overrides every earlier sharing rule. No account can see another
account's weight, body measurements or progress photos: not a supporter, not a
family member, not a challenge member, not an administrator. There is no
toggle, because there is nothing to toggle.

It is enforced by **removal**, in one place (`PRIVATE_FOREVER_MODULES` in
`src/lib/authz.ts`), at five layers:

1. Those modules are not in `ALL_FAMILY_MODULES`, so the sharing UI cannot
   offer them and the API rejects them as invalid input (422).
2. `resolveAccess` strips them from every scope it builds, so a grant row left
   over from before the rule has no effect.
3. A viewer's photo-visibility set is empty and `canSeePhoto` returns true only
   for the owner, so `/api/photos/[id]/file` 404s for everyone else.
4. The family snapshot no longer queries weight or photos at all — there is no
   data for a page to render by mistake, and the UI for it was deleted.
5. The migration switches existing grants off, so the stored state agrees with
   the rule rather than merely being overridden by it.

Supporters still see what someone chose to share: challenge participation and
day count, pact streaks, goblin progression, estimated savings, habits,
activity and personal updates.

### My Pacts: any habit, any goblin, as many as you like

The Pop Pact is generalised and renamed. Ten habit presets (soda, energy
drinks, candy, fast food, junk food, late-night snacking, mindless snacking,
caffeine, social media) plus a custom option; eight goblin bodies drawn from
the original artwork, so an energy-drink goblin is recognisably the same
creature in a different costume. Each pact has its own name, goblin,
motivation, dates, eliminate-or-reduce mode, limit, baseline, price, sharing
preference, history, streaks, savings and milestones.

**Savings are honest by construction.** Only days actually recorded produce a
saving — a gap in the log is a day we know nothing about, not a win — and each
recorded day stores the baseline and price in force at the time, so correcting
either later never rewrites what is already banked. Projections are computed
and labelled separately. Two pacts covering the same habit count the overlap
once rather than twice.

**Milestones** come in four kinds, deliberately distinct: consecutive-day
streaks (1, 3, 7, 14, 30, 60, 90, 180, 365), cumulative days kept, money
(\$10 → \$5,000) and items avoided (10 → 1,000). Money and item badges only
exist for pacts that track money. A setback resets the streak and nothing
else: every milestone earned stays earned, and the dashboard says so.

**The goblin** progresses with the streak — smug, rattled, furious, fading,
beaten — and previously unlocked stages stay visible. It never mocks a
setback; the worst it does is go back to smug.

### Share My Win

A graphic studio that draws on the device: square (1080×1080), story
(1080×1920) and landscape (1200×630), light or dark, with optional logo, name,
challenge name and date. Pact milestones, savings, items avoided, streaks,
challenge progress, challenge completion, activity, and one or two progress
photos for a before-and-after. Native share sheet via the Web Share API where
available, download and copy-caption everywhere else. Suggested captions
match the examples in the brief.

Nothing is uploaded, no public URL is minted, and generating a graphic changes
no internal permission. Weight is excluded from every graphic unless the
person ticks the box for that one export, and the studio says plainly that
anything shared externally cannot be recalled.

### Start Over

Two separate doors under Settings:

- **Restart setup** — the whole wizard again, with every entry kept.
- **Reset all my data** — permanently erases tracking data across every
  module, including photo files in storage, and returns the person to the
  start of onboarding.

The destructive one lists exactly what goes and what stays, offers a full
export first, needs the password re-entered plus the word `RESET`, and then a
final confirmation. It runs server-side, is scoped to the requesting account
with no parameter for anyone else's, and keeps the account, credentials,
display name, profile picture, permissions, every relationship and challenge
membership (leaving is a separate tick box). Old updates vanish from supporter
feeds; reminder preferences are cleared so nothing fires for a reset account
until they set up again.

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
| `/pacts`, `/pacts/new`, `/pacts/[id]`, `/pacts/[id]/edit`, `/pacts/[id]/craving` | My Pacts |
| `/share` | The Share My Win studio |
| `/settings/start-over` | Restart setup, or reset everything |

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
| `tests/authz.test.ts` | 37 checks pass |
| `tests/energy.test.ts` | 43 checks pass |
| `tests/pact.test.ts` | 59 checks pass (new) |
| `tests/authz-http.test.ts` | **106 checks pass** (was 39) |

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
- Creating a pact through the UI, with the savings projection updating live,
  then recording a day and seeing the milestone celebration fire.
- A setback: the streak reset to day one while all eight earned milestones and
  the banked savings stayed exactly where they were.
- Multiple pacts at once, including a reduce-style one where staying under the
  limit and going over it produce different recorded statuses.
- A supporter seeing a shared pact's streak and milestones, and seeing no
  weight figure or photo anywhere.
- The share studio drawing all three formats, both themes, with and without a
  photo, and downloading a real PNG.
- A full reset on a throwaway account: every module emptied, the account,
  name, relationship and challenge membership intact, the supporter's own
  account untouched, and the next request redirected to setup.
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
11. **`emptyDraft` lived in a client component** and was called from a server
    one, so `/pacts/new` returned a 500. The plain-data helper moved to its own
    module.
12. **The reset rate limit counted failed password attempts**, so three typos
    locked someone out of resetting for an hour. Raised to ten per hour.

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
| **Facebook / Instagram buttons** | There are no per-network share buttons, because posting to them requires paid API integrations the brief rules out. The native share sheet covers them on a phone — it lists whichever apps are installed — and download plus copy-caption covers desktop. |
| **Celebration animation** | A milestone pops up with the badge and its message; there is no confetti animation. |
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
17. **The legacy `PopPact` tables are copied, not moved.** The new system reads
    from `Pact`; the old rows stay as a safety net and are only deleted when
    someone explicitly resets their own data.
18. **Overlapping pacts take the larger saving, not the sum.** Someone with a
    soda pact and a junk-food pact has not saved the same purchase twice, and
    the overview says when it has done this.
19. **A missing day is neither a win nor a failure.** Savings and the kept-day
    count come only from recorded days; the streak runs from its anchor. This
    is the single rule that keeps the money figure honest.
20. **Photo visibility levels were kept, not deleted.** They no longer grant
    anyone else access, but they still govern what the owner may include in
    their own exported graphic.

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

---

# Part two — the visual and analytics upgrade

The pages worked but looked thin: one oversized card per row, a long scroll,
and almost no way to see a trend. This part rebuilds the way the data is
shown, without changing what any of it means.

## 13. A shared chart kit

Everything that draws a number now comes from one place.

- **`src/lib/chart-theme.ts`** — one palette, so a colour always means the same
  thing: lime is the thing you are doing, electric blue is water, mint is
  movement, coral is a setback. Every value resolves through the same CSS
  variables as the rest of the app, so charts follow the light and dark themes
  with no second definition.
- **`src/components/charts/index.tsx`** — `StatRing`, `BarSeries`, `AreaSeries`,
  `LineSeries`, `CalendarHeatmap`, `MacroBar`, `StatTile`, `ChartCard` and
  `ChartEmpty`. Tooltips are touch-friendly and show the exact date and value.
  Axis maxima round to readable numbers, and a goal line always fits inside
  the axis instead of falling off the top of it.
- **`src/components/charts/TrackerAnalytics.tsx`** — the analytics block shared
  by food, hydration, activity and the progress page: a daily chart with the
  goal marked, a Day / Week / Month toggle, 7/30/90-day ranges, and the
  headline figures underneath.

Charts were checked at **zero entries, one entry and ninety days** of history.
With nothing to draw they render a sentence that says what one entry would get
you, not a shrug.

**Contrast.** Secondary text was `#667085` on `#101828`, about 4:1 — tiring at
11–12px. It is now roughly 6.5:1 in dark mode and darker in light mode, which
is the single biggest readability change in this release.

## 14. Weight — rebuilt, and the reported bug is fixed

**The bug:** the weight chart said "no weigh-ins yet" when a weigh-in existed.
The range filter required two points inside the window and fell back to
`points.slice(-2)`, which returns one item when only one exists; the chart then
refused to draw at `length < 2`. A single weigh-in now renders as a starting
data point, with the line "That is your starting point. A second weigh-in
draws the line." Fixed in `src/components/move/WeightView.tsx`, and covered by
tests that assert the one-entry case specifically.

The page now shows starting weight, current weight, goal weight, total lost,
remaining, percent of goal, a 7-day rolling average, weekly and monthly
changes, lowest weight and the weigh-in count; an interactive chart carrying
the raw weigh-ins, a smoothed trend line, a goal reference line and milestone
markers; a progress bar to the next milestone; an estimated goal date; and the
full history, where **tapping any entry edits or removes it** (new `PATCH
/api/weight`). Ranges are 7D / 30D / 90D / 1Y / All.

Two deliberate restraints in `src/lib/weight-math.ts`:

- **Nothing is invented.** Stats that need history return null rather than a
  plausible-looking number. One weigh-in gets you one weigh-in.
- **The estimated date is capped at a safe pace.** It needs at least four
  weigh-ins over fourteen days, and if the observed pace is faster than about
  2 lb a week the date is computed at the slower, sustainable pace and a note
  says why. An aggressive fortnight never becomes a flattering target.

## 15. Today — a dashboard instead of a list

A new hero card carries the day's completion ring, current and longest streak,
money saved across pacts, your goblin, and the last seven days as a strip.
Below it, the cards are a 2-column grid on a phone and 3 on a desktop, each
with a ring or a figure and a one-tap action: **+8 oz**, **+10m**, **+1
serving**, **Record today**, **Log food**. Water buttons come from your own
saved presets. Tapping one writes immediately and nudges the card.

Reordering still works, and still only shows trackers you have switched on.
Electrolytes and Check-in became cards of their own (they were buried in a
"quick links" row), so they can be reordered and hidden like everything else.

**How the completion percentage is worked out** (`src/lib/day-score.ts`):

- **Food counts as done when it is *logged*, never when it is low.** Rewarding
  a smaller number would make the dashboard cheer for skipping meals. A 600
  calorie day and a 2,000 calorie day score identically; both are tested.
- **Every slot caps at 100%.** Four litres against a two-litre goal is not 200%
  of a day.
- **A day with nothing scheduled is skipped, not failed.**
- **The streak is "days you showed up", not "days you were perfect".**

## 16. Food, hydration and activity

- **Food** — calorie ring, a protein bar against your goal, a "where the energy
  came from" split showing protein / carbs / fat as a share of the energy
  recorded, and calorie and protein history with daily, weekly and monthly
  views, the goal marked, daily averages, days logged and best day.
- **Hydration** — the ring went from 218px to 122px and now shares a card with
  the day's goal, last drink and next reminder; that alone removed a full
  screen of scroll. Quick-add presets stay, with water history and, when the
  module is on, electrolyte history below.
- **Activity** — movement and step history with goals marked, plus an all-time
  personal records panel (longest walk, furthest distance, most steps).

For calories the goal is treated as a **ceiling**, not a score: "days at or
under goal" rather than "days at goal", and no streak counter, because a run
of days under a calorie target is exactly the thing this app should not be
turning into a game.

## 17. Pacts and the Progress tab

Each pact now has a consistency chart (weekly or monthly), a success rate over
recorded days, and days kept against days recorded — alongside the streaks,
savings, goblin stages and milestone list it already had. Unrecorded days are
left out rather than counted as slips.

**Progress** is now a personal analytics dashboard with tabs that appear only
for the trackers you use:

- **Overview** — average daily completion, current and longest streak, active
  days, a ninety-day completion heatmap, participation counts, vote
  consistency and an achievement timeline.
- **Body** — start, now, change, remaining, percent of goal and a ninety-day
  chart. Figures come from your whole history, so they agree with the weight
  page rather than restarting at the window edge.
- **Nutrition**, **Activity** — the same analytics blocks as the tracker pages.
- **Pacts** — streaks, success rate and savings per pact.
- **Photos** — counts and links to the private timeline and the side-by-side
  comparison. Nothing is embedded that could leak into a screenshot of another
  page.

The privacy line at the foot of the page is not decoration: weight,
measurements and photos are still enforced by removal in `src/lib/authz.ts`,
and this page only ever reads the signed-in account's own rows.

## 18. Goal suggestions — audit and three changes

The calorie engine was already individualised (Mifflin-St Jeor on age, height,
weight, sex and activity level) and capped three ways: 0.9 kg/week maximum,
deficit never more than 25% of maintenance, and absolute floors of 1,200 /
1,500 kcal, with minors and pregnancy excluded from suggestions entirely. That
stands. Three things changed:

1. **Protein** was 1.6 g/kg of *current* weight, which asks someone at 150 kg to
   eat 240 g a day. It is now measured against goal weight when that is lower,
   and clamped to 60–220 g.
2. **Water** was 35 mL/kg capped at 4,500 mL. The cap is now 4,000 mL and it too
   uses goal weight when lower. Past about four litres from drinks there is
   nothing to chase and at the extreme there is real harm.
3. **A goal weight below a healthy BMI for your height** now gets a note in
   onboarding and in Settings → Goals: the range, a suggestion to talk to a
   doctor, and a reminder that the app will not cut calories further to chase
   it. It is a note, not a diagnosis and not a block.

## 19. A bug found on the way: `next dev` was broken

`npm run dev` returned HTTP 500 on **every** page with `Module not found: Can't
resolve 'http'`. Next builds `instrumentation.ts` for the edge runtime as well
as Node, and the `NEXT_RUNTIME` guard inside it does not stop the bundler from
resolving `web-push`, `node-cron` and `crypto` for that build. The boot code
moved to `src/instrumentation-node.ts`, which `next.config.mjs` aliases out of
the edge bundle. Production builds were never affected; local development was
completely blocked.

## 20. How this was verified

A throwaway PostgreSQL instance, the real migrations, the real seed, and a real
browser.

- **Every migration replayed from scratch**, then ninety days of fixture history
  loaded, then every page in the app visited at 420px and 1280px: **43 routes,
  all HTTP 200, zero console errors and zero page errors.**
- **Quick-log buttons exercised with real clicks** and the rows confirmed in the
  database: 8 oz of water, 10 minutes of movement and a habit vote all written
  and still correct after a reload.
- **The weight page checked at zero, one and many entries** — the one-entry case
  being the bug that was reported.
- **Both themes checked**, and the remaining hard-coded hex colours in the ruck
  and vitals charts moved onto the shared palette so they follow light mode too.
- **`npm test`: 335 checks pass** (20 reminders, 17 food, 15 progress, 55 energy,
  59 pact, 61 weight, 39 day-score, 32 series, 37 authorization).
  `tsc --noEmit` clean, `next lint` clean, `next build` succeeds.

New test files: `tests/weight.test.ts`, `tests/day-score.test.ts`,
`tests/series.test.ts`. They cover the thin-data cases on purpose — zero
entries, one entry, missing days in the middle of a range — because those are
where the reported bug lived.

## 21. Data safety

No schema change, no migration, nothing destructive. This release adds one API
method (`PATCH /api/weight`, scoped by `userId` so an id from another account
matches nothing) and otherwise only changes how existing rows are displayed.
Dashboard layouts, goals, module choices, pacts, photos and sharing permissions
are untouched; two new dashboard cards appear in their default positions for
accounts that already have a saved layout.

## 22. Still outstanding

Unchanged from the first report, and not fixable from here:

- **The live deployment cannot be verified** — no Railway credentials in this
  environment. `APP_URL` is still `http://localhost:3000` in `.env`.
- **Backup availability cannot be confirmed**, so the rollback plan is still
  "redeploy the previous commit", which is safe here only because this release
  has no migration.
- **Photo storage persistence** can only be checked from the live admin
  Instance tab. If it reads *No*, add a Railway Volume at `/data` before anyone
  uploads a photo.
- Push delivery through a real push service, email for password resets, and
  per-network share buttons all remain untested or unbuilt for the reasons
  given in the first report.

---

# Part three — food logging and nutrition import

Four ways into the food diary, two of them new, and neither costs anything to
run.

## 23. Four ways to log a food

The add sheet now opens on a chooser rather than straight into a form:

| | |
|---|---|
| 📷 **Scan a label** | Photograph the nutrition panel |
| 📋 **Paste nutrition** | From an AI, a menu, anywhere |
| ✏️ **Enter it myself** | Type the numbers in |
| ⭐ **Saved foods** | Recent, favourites, meals and recipes |

Saved meals and recipes were already in the food library but could only be
managed there, not logged from the day. They now appear at the top of the
saved list and go in with one tap.

## 24. The label scanner

Tesseract.js, running in the browser. No API key, no upload, no per-scan cost
and no limit — the picture is read on the device and never leaves it.

**Everything is served from this origin.** The worker, the WebAssembly core
and the English model all live in `public/tesseract` (about 14 MB), so the
scanner has no third-party runtime dependency and keeps working if a CDN
disappears. The service worker caches them after first use, which makes the
second scan instant and offline-capable. Three core builds are vendored —
relaxed-SIMD, SIMD and plain — so the engine can pick whichever the phone
supports, which is what keeps older iPhones working.

**Preprocessing** (`src/lib/image-preprocess.ts`), all on a canvas:

- the camera's own orientation is honoured, with manual quarter-turns as well;
- cropping by edge sliders rather than a drag box, because dragging a crop
  handle inside a scrolling sheet fights the scroll on a phone;
- greyscale and a contrast stretch between the 2nd and 98th percentile, so one
  glare spot cannot flatten the whole image;
- an optional local adaptive threshold for a shadowed or glossy photo, which
  compares each pixel to its neighbourhood instead of to one global cutoff;
- a size floor, because below about 1000px Tesseract starts dropping the
  indented sub-lines, and an area cap, because an oversized canvas on iOS
  silently comes back blank rather than throwing.

**Reading the panel** (`src/lib/nutrition-parse.ts`) extracts serving size,
servings per container, and all seventeen nutrients the app knows: calories,
protein, carbs, total fat, saturated fat, trans fat, fibre, sugars, added
sugars, cholesterol, sodium, potassium, calcium, iron, vitamin D, vitamin A and
vitamin C.

Three rules shape the parser:

1. **A percentage is not an amount.** "Total Fat 8g 10%" has one amount and one
   daily value. Reading the 10 as grams is the classic label-scanner bug, and
   there is a test named after it. A line carrying only a percentage records
   the daily value and flags itself rather than inventing grams.
2. **Nothing is invented.** A nutrient not on the label is absent, not zero.
   "Less than 1g" is a ceiling, not a measurement, so it reads as zero and says
   so.
3. **Doubtful readings are flagged, not hidden.** An amount outside the
   plausible range for one serving, macros that cannot produce the stated
   calories, or saturated fat above total fat each raise a note on the
   confirmation screen. Editing the value clears the flag.

OCR glyph confusions are repaired only inside something that already looks like
a number — `15O` becomes 150 and `l60mg` becomes 160mg, while "Iron" is never
touched and "8oz" never becomes 80.

## 25. Smart text import

Paste an assistant's reply, a restaurant page, a markdown table, a JSON blob or
a single typed line. The parser handles all of them, and several foods at once.

**Totals are never counted twice.** A row named "Total" is caught by name, and
a last row whose calories add up to everything above it is caught by
arithmetic. Either way it is shown, marked, and left unticked, so importing a
meal and its own total cannot double it. A genuine fourth food that is not the
sum is left alone — both cases are tested.

A **Copy AI prompt** button hands over a prompt that asks for one line per
food, forbids a total line, and tells the assistant to leave out values it does
not know rather than guessing. A test parses the prompt's own example format
back, so the thing we ask for is always something this importer can read.

## 26. The confirmation screen

Shared by both features. Every value is editable; found nutrients show and the
rest are one tap away; flagged readings are outlined; a daily-value percentage
is displayed beside its amount but never saved as one. The **servings eaten**
box recalculates every total as you change it, and each row can be renamed,
reassigned to a different meal, or dropped.

## 27. Nutrition dashboard and tracked nutrients

The day's totals now show whichever nutrients you chose, and a picker under
**Profile → Tracking** chooses them. Turning one off only hides it: everything
a label provides is still recorded, so nothing is lost by changing your mind.
Below the calorie and protein charts, a nutrient picker charts the history of
any other tracked nutrient with the same day / week / month views.

## 28. Data and privacy

One additive migration (`20261130000000_nutrition_detail`): eleven nullable
columns each on `FoodItem` and `FoodLogEntry`, and one `trackedNutrients` array
on `UserPreference`. No `DROP`, no `TRUNCATE`, no `DELETE`, no column
alteration. Existing rows keep NULL for the new nutrients, which is correct —
they were never recorded, and that is not the same as zero. An empty
`trackedNutrients` falls back to the defaults, so no existing account loses
anything from its food page.

Nutrition is health data and stays private: every query is scoped to the
signed-in account, and none of the new fields is added to any family, supporter
or administrator view.

## 29. How this was verified

- **The scanner, end to end, in a real browser.** A nutrition panel was
  rendered to an image, uploaded through the actual file input, preprocessed
  and read by Tesseract in the page. All sixteen values on the label came back
  correct — calories 230, fat 8, saturated 1, trans 0, cholesterol 0, sodium
  160, carbs 37, fibre 4, sugars 12, added sugars 10, protein 3, vitamin D 2,
  calcium 260, iron 8, potassium 235 — with every daily-value percentage kept
  out of the amounts. A slightly rotated copy of the same label read
  identically.
- **The importer, end to end.** An assistant-style reply with two foods and a
  total was pasted in: three rows parsed, the total detected and unticked, the
  save button offering "(2) · 970 cal", and the database afterwards holding
  exactly two rows with unrecorded nutrients left NULL.
- **A saved meal** was built in the library and logged from the day page, both
  items landing in breakfast.
- **Mobile.** Both the iPhone 13 and Pixel 7 device profiles: no horizontal
  overflow on Today, Food, Weight, Progress or Hydration, and the full scan
  succeeded on both.
- **43 routes swept** again at phone and desktop width with no console or page
  errors.
- **`npm test`: 442 checks pass**, including 107 new ones for the parsers.
  `tsc --noEmit`, `next lint` and `next build` all clean, and the migrations
  replay from scratch on an empty database with no drift.

## 30. One limitation worth stating plainly

**The Safari engine itself could not be tested here.** WebKit is not installed
in this container and could not be downloaded, so the iPhone runs above
exercised the iPhone viewport, touch model and user agent under Chromium — the
layout, not Apple's engine. The code paths that differ on Safari were handled
deliberately rather than by testing: `createImageBitmap` falls back to an
`<img>` on any failure (Safari before 16.4 rejects the orientation option),
canvas area is capped because iOS returns a blank canvas instead of throwing
when it is exceeded, clipboard reads are behind a user gesture and fail
gracefully, and no regular expression uses lookbehind. The first thing to try
on a real iPhone is a scan; if the reader will not start there, the paste
importer is the fallback and needs none of that machinery.

---

# Part four — a tighter dashboard and the weekly recap

## 31. The dashboard, rebuilt again

**Density.** Card padding dropped from 16px to 10px, the rings from 78px to
62px, and the hero from a five-figure block to a single row. The same
information now fits in roughly half the scroll it did.

**Pin, collapse, reorder.** An *Arrange your dashboard* sheet at the foot of
the page lets you drag cards into any order, pin the ones that matter to the
top, collapse a card to a one-line headline, or hide it entirely. Dragging
uses pointer events rather than HTML5 drag-and-drop, which does not fire on
touch at all, and every row also has up and down buttons so the list works
from a keyboard. Collapsing is also one tap on the card itself. Hiding never
deletes anything.

**No more duplicated streaks.** The Goblin, both streaks, the money saved and
the week-at-a-glance calendar are now one card. Previously the hero showed a
participation streak and the pact tile showed a pact streak — two different
numbers, side by side, looking identical.

**Cheers moved up**, directly under the recap card and above the trackers.

**Today's votes** is now a full-width card with a progress bar, and completed
votes can be folded away with one tap.

**No more odd gaps.** Half-width tiles pair up between the full-width ones;
when a run has an odd number, its last card widens to fill the row. Done per
run, because a full-width card in the middle restarts the pairing.

**Whole cards are tappable** to their analytics page, with the quick-log
buttons in a footer *outside* the link — a button inside a link is a trap on
touch.

**Sparklines** on food, hydration, movement and weight, drawn from the last
fourteen days. Gaps are drawn as gaps, never bridged: a flat line across a
week nobody logged would be a lie, and with fewer than two real points the
sparkline renders nothing at all.

**Icons, not emoji** (`src/components/ui/Icon.tsx`): forty icons on a
24-unit grid with a consistent stroke, inheriting the surrounding colour.
The Goblins keep their own artwork — they are characters, not icons.

**Contrast** lifted again: secondary text from about 6.5:1 to about 8:1 in
dark mode and darker still in light, and every `text-cream/70`,
`text-cream/85` and `text-slate/70` in the codebase replaced with a solid
value.

**First name in the greeting**, via a new `firstName()` helper. The previous
one honoured a chosen display name verbatim, which is right on a profile card
and reads oddly in "Good afternoon, Cody Williams."

## 32. Votes that tick themselves

A habit can now name the activity that completes it, and logging that
activity ticks it. Logging a weigh-in completes "log morning weight"; the
first glass of water completes "drink first water"; recording a pact day
completes that pact's vote. The wording of a new habit is used to suggest the
link, which the person can change or clear.

Three rules make it trustworthy, all tested:

- **An automatic tick is marked as automatic.** Deleting the weigh-in
  withdraws it; a tick made by hand is the person's own statement and is never
  withdrawn by the app.
- **It does not un-tick something that still has a reason to be ticked.**
  Deleting one of three glasses of water leaves the water vote standing — the
  sync re-checks whether *anything* is still logged that day.
- **It never invents a vote.** A habit only counts on a day it is scheduled
  for, and never before it existed, so back-dating a weigh-in cannot
  retroactively create votes.

**The day's percentage now agrees with the vote list.** When there are votes,
the ring *is* the votes; without any, it falls back to the enabled trackers.
Previously the ring ran its own calculation and the two numbers sat on one
screen disagreeing.

## 33. The weekly recap

Monday to Sunday, in the person's own timezone, available from 6pm on Sunday
and finalised once Sunday has actually ended — so the last entries of Sunday
night are counted. Correcting an old entry and reopening that week recomputes
it: the stored row is a cache, never a second source of truth.

**Sections**, each present only if the tracker behind it is switched on:
weight journey (start, end, weekly and total change, next milestone, graph),
nutrition (averages, days logged, days within goal, graphs), hydration
(total, average, days at goal, electrolytes), movement (minutes, workouts,
rucking, most active day, personal records), pacts (per pact: days kept, both
streaks, money saved this week and in total, milestones, week calendar),
daily votes (completion, most consistent habits, the ones that could use more
attention, best day, heatmap), community (cheers in and out), and a closing
"worth keeping" of milestones, achievements, records and quiet improvements
on last week.

**The experience** is a swipeable stack of cards with a progress bar, counted-up
figures, real charts, keyboard arrows, and a *skip to the full summary* that
puts everything on one page.

**The writing** is generated from the actual numbers with no AI API of any
kind — a set of branches over what was recorded. Four rules hold across every
line, with a test that greps the whole output for them:

- Missing is not zero. A day nobody logged is left out of an average rather
  than dragging it down.
- Nothing judgemental. A quiet week gets an honest number and a kind line;
  the harshest phrase anywhere is "could use more attention."
- Consistency is the achievement. A week of unusually fast loss gets a quiet
  note that fast weeks are mostly water and hard to hold — never a cheer —
  and no weight figure is ever offered as something to share.
- Only what is switched on, and an unfinished week says so.

**Next week's focus** closes each recap: up to three priorities and a sentence
to yourself, with last week's intention shown above it. It is explicitly a
note, not a setting — nothing chosen there changes a goal, and the card says
so with a link to where goals actually live.

**Weekly Recaps** is a new tab in Progress: every week, unread ones marked,
with a week-on-week bar of how many days each one was active.

**Sharing** builds a graphic on the device from lines you tick. Only lines the
recap marked shareable are offered, and weight, measurements, photos,
nutrition and vitals are never among them. Square, story and landscape, light
or dark, name optional, download or the native share sheet.

**Notifications** ride the existing scheduler — no second service and no new
cost. Sunday evening in the person's timezone, with a per-user switch under
notification settings, and duplicate-proofed twice: `notifiedAt` on the recap
row and the dedupe key on the push itself. A week with nothing recorded is
never announced.

## 34. Data

One additive migration (`20261201000000_recap_and_auto_votes`):
`autoSource`/`autoPactId` on `Habit`, `auto` on `HabitCompletion`,
`pinned`/`collapsed` on `DashboardCard`, `weeklyRecapEnabled` on
`NotificationPreference`, and the new `WeeklyRecap` table. No `DROP`, no
`TRUNCATE`, no column alteration; every column is nullable or defaulted, and
the new table is empty on arrival.

## 35. How this was verified

- **Automatic votes, end to end in a browser.** Logging water from the
  dashboard ticked the water vote with an "auto" badge; a weigh-in ticked the
  weight vote; deleting one weigh-in while another remained that day left the
  vote standing; deleting the last one withdrew it; and the hand-ticked "No
  pop" vote survived all of it. Confirmed in the database each time.
- **The recap, end to end.** Nine cards, every section rendering its charts,
  a week-over-week comparison ("up 5 oz on last week"), the share canvas
  drawing at 1080×1080, and the full-summary view.
- **Arranging the dashboard.** Pinned Weight, collapsed Hydration and moved
  Food up, saved, reloaded: Weight sat pinned at the top with its pin marker,
  Hydration showed as a single line, and Food had moved.
- **Mobile.** iPhone 13 and Pixel 7 profiles: no horizontal overflow on any
  main page.
- **45 routes swept** with no console or page errors, migrations replayed
  clean on an empty database, `tsc --noEmit`, `next lint` and `next build` all
  clean, and **`npm test` passes 565 checks** — 123 of them new, covering the
  habit-matching rules, the week boundaries, and the recap's arithmetic and
  tone.

## 36. Still outstanding

Unchanged, and still not fixable from here: no Railway credentials, so the
live deploy cannot be verified; `APP_URL` is still `http://localhost:3000`;
backup availability cannot be confirmed; photo-storage persistence can only be
checked from the live admin Instance tab; and WebKit is not installed in this
container, so Safari's own engine remains untested — the iPhone runs above
exercise the iPhone viewport under Chromium.

---

# Part five — pacts that fit any habit, and both roles at once

**Commits:** `a01370e`, `75f7ba1`, `40bcbd9`, `33a9f22`
**Scope:** 61 files, +5,436 / −714 lines
**Tests:** `npm test` passes **776 checks** (211 new), plus 123 HTTP
authorization checks against a throwaway database.

## 37. The pact system was soda with extra steps

The habit was configurable. Nothing else was. Someone who picked social media
got two buttons reading "Kept It" and "Had Some", a money-saved card for a
habit that costs nothing, a streak that counted every day nobody recorded, and
no way to say how long they had spent. The example in the brief — a 30-minute
daily limit that could not be entered, let alone tracked — was exactly right.

The fix was not to special-case social media. It was to make a pact a
**configuration** and derive everything else from it.

**`src/lib/pact-config.ts`** holds the configuration and the vocabulary built
from it:

- **Goal types.** Stop it completely, cut it down, build something good.
- **Twelve units.** Minutes, hours, times, servings, drinks, items, dollars,
  pages, sessions, cigarettes, a plain done/not-done, and a unit you name
  yourself.
- **Daily or weekly targets**, as a ceiling or a minimum.
- **A vocabulary**: the prompt, the buttons, the goal sentence, the word for a
  good day, the quick-add amounts, whether money means anything here, whether
  "remaining" or "to go" is the right phrase, and whether the period is today
  or this week. Every string the pact UI shows comes from here.

**`src/lib/pact-stats.ts`** judges the days:

- A streak is consecutive **recorded and met** periods. Silence extends
  nothing and breaks nothing.
- Incomplete, unrecorded and confirmed are three different states, and today
  is never finalised early.
- A weekly goal is judged over its week, not as seven daily ones.
- A longest streak already earned is a floor: no recalculation takes a record
  away.

**`PactEntry`** makes several entries a day normal — fifteen minutes at lunch,
ten more in the evening — each editable and removable, with the day's total
recomputed from them.

What that produces, with nothing habit-specific anywhere in the code:

| Pact | What the screen says |
| --- | --- |
| No soda | "How did soda go today?" · *Stayed clear of soda* / *Had some soda* |
| Social media, 30 min/day | "15 of 30 minutes · 15 minutes remaining" · +5 +10 +15 +30 |
| Energy drinks, 1/day | "1 of 1 drink · Right on your limit" |
| Gaming, 2 hr/day | "0.5 of 2 hours" · +0.5 +1 +2 |
| Reading, 20 min/day | "15 of 20 minutes · 5 minutes to go" |
| Exercise, 3 sessions/week | "1 of 3 sessions · 2 sessions to go", streak counted in weeks |
| Prayer, daily | *Did it today* — one button, no counters |
| Two chapters a day (custom unit) | "At least 2 chapters a day" |

Money appears only where a price is configured. "Avoided" appears only where
something is being avoided — a reading habit is never told what it avoided,
and a time limit now earns "75 minutes reclaimed" rather than "75 Avoided".
Going over a moderation limit reads "5 minutes over today. Tomorrow starts at
zero again." — recorded, not scolded.

## 38. Editing a pact keeps its history

Renaming a pact, swapping its goblin, moving the limit, changing the unit or
switching from a daily to a weekly goal all leave every recorded day intact.
That holds because **a finished day keeps the verdict stored when it was
recorded**; only today is judged by the goal as it now stands. Tightening a
limit from 30 to 20 minutes does not retroactively turn kept days into slips.

Verified in the browser: renaming "Social media" to "Phone time", renaming its
goblin, raising the limit to 45 and then switching to 200 minutes a week kept
all three of the day's entries, the recorded-day count and the streak, and
moved the streak from days to weeks.

## 39. Participants and supporters are the same kind of account

Someone who tracked their own habits *and* supported somebody else had nowhere
to see the people they support: the supporter view was behind a navigation tab
only non-participants were given. The capabilities were already independent in
the data model; the interface simply did not admit it.

**Community is now three sections**, all available at once:

1. **People I support** — each person's shared pacts with their real goal and
   honest streak, their shared wins, today's votes and walk where permitted, a
   prominent **Send encouragement** button, and a way to stop following.
2. **My supporters** — who supports you, what each can see, whether support
   runs both ways, the encouragement you have been sent, and a heart or
   thank-you to answer with.
3. **Community activity** — the existing feed.

**Encouragement** is a `FamilyMessage` with a kind, so one inbox holds both and
push notifications already worked. The seven offered phrases are exactly those
asked for; anything else is a custom note. The recipient can acknowledge or
take the acknowledgement back, and does not need to be tracking anything to do
either.

**Today** gains one compact row per person supported — their streak, their most
recent shared win, and a one-tap cheer — rather than a second dashboard.

**Invitations** now ask what the invitation is *for*: to support you, to track
alongside you, or both. "Both" is one invitation, not two.

**A supporter can start tracking** from their own profile, without a new
account. Every relationship, every message sent and every permission granted
survives it, and it works in reverse too: stopping participating does not cost
anyone their relationships.

## 40. Privacy, re-checked rather than re-stated

Nothing was loosened. The rule that weight, body measurements and progress
photos are private to one person still holds, still by **removal** in one
place, and the supporter payload is still built from granted modules only.
What is new is that it is now tested from the outside:

- Neither default permission set contains anything on the private-forever
  list, or the journal.
- There is no sharable module for food, calories or vitals at all, so no grant
  can expose them.
- With **every** grantable module granted — the worst case a participant could
  configure — the supporter snapshot contains no photos, no weight comparison,
  and no key for weight, calories, food, vitals or the journal.
- Support running both ways gives each side exactly what the other granted and
  nothing more.
- An administrator with no relationship resolves to no access and cannot read
  a photo.

73 authorization checks (up from 37) and 123 HTTP checks (up from 104) now
cover these, including pact entries, encouragement, acknowledgement and
starting to participate.

## 41. Five bugs found by testing the scenarios

1. **`recordDay` normalised an already-normalised day key**, so every day
   recomputed from entries landed one day earlier for anyone west of UTC. The
   first logged minutes went to yesterday; the screen showed zero. Found by
   logging 15 minutes and watching the figure not move.
2. **Returning `fail()` from inside `handler()`** wrapped one response in
   another and answered **200**: an empty encouragement note and a disallowed
   reaction were both accepted. Now a thrown `InvalidInputError` maps to 422.
   Swept the other 84 `fail()` call sites; no other route did this.
3. **A weekly goal measured today against the weekly target**, so three
   sessions a week read "1 of 3 today". The running total now covers the
   goal's own period and says "this week".
4. **A yes/no habit got a progress bar**, quick-add amounts and the phrase
   "done of done today". It now gets one button and reads as a state.
5. **A day recorded before entries existed would have been replaced** by the
   first entry added to it: recomputing from entries alone discarded the
   stored total. The existing total now becomes an entry of its own first, so
   an existing user who taps "+1" on a day they already recorded ends with the
   sum, not the new figure alone. This one is covered by a database-backed
   test (`npm run test:pacts-db`).

Also fixed along the way: a typed unit of "chapters" became "chapterses"; a
money chip read "$0.00 saved" where nothing had been saved; and supporters were
shown the old days-since-anchor streak rather than the honest one.

## 42. Existing accounts

New accounts no longer get a soda pact nobody asked for — which habit someone
is fighting is theirs to choose, and the dashboard offers to start one. Every
existing pact keeps working:

- `mode` gains `BUILD`; `ELIMINATE` and `REDUCE` are untouched.
- `targetAmount` / `targetPeriod` are backfilled from `limitAmount` /
  `limitPeriod`, and both columns are written on every save.
- `unit` is backfilled by habit: drinks for soda and energy drinks,
  cigarettes for smoking, minutes for social media, items otherwise.
- Streaks, savings, milestones and recorded days are all preserved.
- Milestone labels already earned keep the wording they were earned with.

**Migration replay, on production-shaped data.** A database was built to the
state before this work, filled with an old Pop Pact (41-day record, three
recorded days, an earned milestone), an energy-drink limit, and a pinned
family message; then the three new migrations were applied. Every row and
every figure came through unchanged, the backfill produced exactly the
configuration above, the old message reads as a `MESSAGE` and keeps its pin,
and all three migrations are **idempotent** — re-running them is a no-op.

**Rollback.** All three migrations are additive only: new nullable columns,
new columns with defaults, two new enum values, one new table, one new index.
No column is dropped, renamed or retyped, and no data is deleted or rewritten
in place. So the previous release runs unchanged against the new schema, and
**a rollback is a code rollback alone** — no schema surgery, no data loss.
Re-deploying the previous image is sufficient and safe.

**Backups.** Still not verifiable from here: this container has no Railway
credentials, so whether Postgres backups are enabled on the live project
cannot be confirmed. Please check Railway → Postgres → Backups before
deploying, and take a manual snapshot first. The migrations above are additive
and reversible by code rollback, which is the mitigation available from this
side — it is not a substitute for a backup.

## 43. How this was verified

- **`npm test`: 776 checks**, 211 of them new, covering the configuration
  vocabulary for every goal type and unit, day outcomes, streaks (including
  that a gap breaks a run, an open day does not, and a stored record is a
  floor), weekly judging, the encouragement rules, pluralising a typed unit,
  and history never being re-judged.
- **73 authorization checks** and **123 HTTP checks** as described above.
- **Browser runs, on a throwaway database.** Eight pacts created through the
  guided flow — soda, energy drinks, social media, gaming, exercise, prayer,
  reading and a custom two-chapters-a-day — each logged against, each read for
  its own wording; going over a limit and correcting it by editing an entry;
  renaming and re-targeting a pact and confirming its history held.
- **Two accounts, end to end.** A "Both" invitation, signup through the link,
  the new account's Community tab showing the person they support, all seven
  presets, sending encouragement, the recipient acknowledging it with a heart,
  sharing a pact and watching it appear on the supporter's side, and the
  compact row on the supporter's own dashboard. No money, weight or private
  figure appeared on the supporter's side at any point.
- **`tsc --noEmit`, `next lint` and `next build`** all clean.

## 44. Still outstanding

Unchanged from part four, and still not fixable from inside this container: no
Railway credentials, so the live deploy cannot be driven or verified from here;
`APP_URL` is still `http://localhost:3000` in the example environment; backup
availability on the live database cannot be confirmed; and WebKit is not
installed here, so Safari's own engine remains untested — the iPhone-viewport
runs above are Chromium.

One deliberate limitation: milestone labels earned before this work keep their
old wording, including "50 Avoided" on a pact now measured in minutes.
Rewriting them would be rewriting history, and the figures behind them are
unchanged.

---

# Part six — following people, without going through settings

**Commits:** `3021511`, `82a0252`, `e7d471b`, `207c370`
**Scope:** 39 files, +3,865 / −498 lines
**Tests:** `npm test` passes **833 checks** (57 new), plus **147** HTTP
authorization checks against a throwaway database.

## 45. The complaint, and what was actually wrong

Seeing somebody you support took three taps into Profile. Underneath that
were two deeper problems: invitations were built only for bringing *new*
people to the app — a code, a link, a signup — so there was no way to reach
somebody already here; and the only ask available was "watch me".

## 46. Connecting two accounts that both exist

`ConnectionRequest` covers three asks, kept deliberately separate because
they mean different things:

| | What it means | Who decides what is shared |
| --- | --- | --- |
| **Request to follow** | I want to support you | You do |
| **Invite to follow me** | Would you support me | I do |
| **Request mutual support** | Both at once | Each of us, for our own side |

Accepting creates the same `FamilyRelationship` rows the rest of the app
already reads, so there is one sharing model rather than a second social
system beside it. Mutual support is added to an existing relationship by
filling in the missing half — nothing is removed and rebuilt, and the half
that already worked keeps its permissions until its owner changes them.

The rule that does not bend: **a request grants nothing by itself**, and the
person whose data it is chooses what is shared. The sender can offer their
own side; they can never help themselves to the other.

**Finding people** works three ways, each respecting a different setting: a
handle or a name finds only people who chose to be findable, and an email
has to be exact — a partial match would make this an address harvester. No
email address is ever returned, only used to match. A new Profile section
holds the handle and both switches, with the distinction written on it:
being found is not being followed.

**Blocking** ends everything in both directions — relationships and open
requests — and stops either person finding or asking the other again.
Unblocking makes them findable again; it does not restore the sharing.

## 47. The switcher

Today now opens with a row of faces: you, everybody you follow, and Add
people. Tapping one opens their dashboard immediately. A coral ring and dot
mean a win they shared since you last looked, cleared by opening it — which
is a recorded fact (`viewerSeenAt`), not a guess.

It is a **view switcher, not an account switcher**. The page it opens has no
write path at all, resolves the same permission scope as everything else,
and says "view only" on its header. There is no code path from it to editing
another person's records, and the HTTP suite checks that the page 404s for
anyone without a live relationship — before a request, after a block, and in
the direction that was never granted.

## 48. The supporter dashboard

A real dashboard rather than a dropdown and a list: their goblin and pact
with the goal in their own words, the week at a glance, four-week
consistency, shared milestones and achievements, today's votes, walk and
tiny wins, their rucking and challenge day where shared, what they have
posted, a prominent **Send encouragement** button, and the encouragement
already sent between you — both directions, so it reads as a conversation.

A section they did not share is **absent, not locked**: the query for it
never runs. Weight, progress photos, food, vitals and journals have no
branch in this page at all, and the footer says so plainly.

The old `/people` dropdown redirects into the new pages, and the dashboard
it used was deleted rather than left to rot beside its replacement.

## 49. Community as the hub

Five sections, scrollable sideways on a phone: **Following**, **Supporters**,
**Invitations** (badged when something waits), **Activity**, **Find people**.
Nothing everyday goes through Profile any more. The invitation centre holds
incoming requests, the older code invitations addressed to this account,
what you have asked and can cancel, and what came of everything already
answered. Accepting opens a sheet that says what the other person will be
able to see *before* anything is granted.

Managing a connection lives where the person is: unfollow and block from the
people you follow, remove or block from your supporters, and a link to
choose exactly what each supporter sees.

## 50. Invitation links, for people who already have an account

Opening an invitation link when you already have an account used to be a
dead end: the signup form refused the email it already knew, and a signed-in
visitor was redirected to a dashboard with the code thrown away.

The code now travels. "Sign in" under the signup form carries it, signing in
lands on the invitation rather than the dashboard, and a signed-in visitor
goes straight to it. Redeeming adds the connection to the account they
already have — **no second account, no second onboarding**, nothing of theirs
changed. Add People offers the two things side by side: find existing
members, or send a link to somebody who is not here yet.

## 51. Notifications

Follow requests, supporter invitations and acceptances, encouragement, and
milestones or achievements shared by somebody you follow. Each is a separate
switch, all default on, all off-able. A shared win reads the same permission
the dashboard does — a pact milestone needs the pacts grant, an achievement
needs the milestones one — so a notification can never announce something
the person could not already see. A failed notification never fails the
thing it was announcing.

## 52. How this was verified

- **57 new checks against a real database** covering search and
  discoverability, the three asks, who may accept, decline or cancel, what a
  block ends, that mutual support adds the missing half rather than
  rebuilding the pair (exactly two relationship rows, and the existing side
  keeps its permissions), and that leaving works from either side.
- **147 HTTP checks**, 24 of them new: a signed-out search refused, a
  one-character search finding nobody, no email in any result, nobody finding
  themselves, asking granting nothing until accepted, a stranger unable to
  accept or cancel somebody else's request, the dashboard opening only after
  acceptance and closing again after a block, the blocked person unable to
  re-ask or to unblock themselves, and a handle belonging to one account.
- **Browser runs across the account shapes**: participant-only,
  supporter-only, dual-role and mutual support — searching, asking,
  accepting, declining, cancelling, the switcher, the supporter dashboard,
  sending encouragement from it, and an invitation link redeemed by an
  account that already existed. No weight, food or private figure appeared on
  a supporter's side at any point.
- **`tsc --noEmit`, `next lint` and `next build`** clean; the connections
  migration is additive and idempotent like the others.

## 53. Still outstanding

Unchanged: no Railway credentials here, so the live deploy cannot be driven
or verified from this container; backup availability on the live database
cannot be confirmed; and WebKit is not installed, so Safari's own engine
remains untested.

One deliberate limit: push notifications are only delivered where the person
has turned reminders on and the server has VAPID keys. Everything a
notification would announce is also in the invitation centre or on the
dashboard, so a missed push never loses anything.

---

# Part seven — polishing the dashboard

## 54. The complaint, and what it was

> "The application is looking much better. I want to focus on polishing the
> existing dashboard rather than adding more unnecessary features."

Every feature had arrived as its own card. The page was a stack of widgets
that each worked and that together read as a list of unrelated things. This
part adds almost nothing; it moves what was already there into a shape, and
makes the numbers on it agree with each other.

## 55. One header, one hero

The greeting used to sit under a band of empty space, with the profile
switcher, the arrange control and the cheers all competing below it.

- `TodayHeader` is now a single row: greeting and date on the left, then the
  notification bell with its unread count, the arrange button, and the
  avatar, which links to the profile. `pb-2 pt-3` instead of the old spacer.
- Profile pictures that fail to load no longer render as a broken image.
  `Avatar` is a client component that catches `onError` and falls back to
  initials, so a dead URL reads as a normal avatar rather than a fault.
- The switcher stays where it was, directly under the header, because it is
  how someone moves between their own dashboard and the people they support.
- `DayHero` is one card holding what used to be four: the completion ring,
  the seven-day strip, the challenge chip and progress bar, and the pact band
  with the Goblin, the streak and its quick-add buttons. The pact and the
  Goblin are the first colourful thing on the page.

## 56. The notification centre

Cheers, messages, comments, pending connection requests and the finished
weekly recap used to appear as cards on the dashboard, each pushing the
trackers further down.

- `/notifications` lists all of them in one place, newest first, each with an
  icon, the sender's avatar where there is one, an unread dot and a link to
  wherever the thing actually lives.
- The bell's count comes from `unreadCount`, which counts the things
  themselves — unread messages, pending requests, unread log rows, an unseen
  recap — rather than keeping a separate tally that could drift. A test
  asserts the badge equals the number of unread items the list returns.
- `NotificationLog.readAt` was backfilled to `sentAt` on migration, so nobody
  opened the new centre to a hundred historical unread badges.

## 57. Density

- The card order is now recap, votes, calories, water, walking, weight,
  fasting, check-in — the things touched daily first.
- Vitals, rucking, electrolytes, photos and quick links default into a
  collapsible **More** group. A person's own choice wins over the default:
  `getDashboardLayout` reads `row.inMore` when a preference row exists and
  only falls back to `card.secondary`.
- `auto-rows-fr` came out of the grid. It had been making *every* row as tall
  as the tallest one in the whole grid, so a one-line check-in card inherited
  the height of the food tile and the page filled with empty space. Grid
  items stretch by default, so adjacent cards in the same row still match.
- A tile with nothing in it used to say "No history yet" and "Nothing logged
  yet" one under the other. `RingRow` now shows one line, preferring the more
  specific of the two.
- Padding came down to `!p-2.5` on tiles and `!p-3` on the votes card.

## 58. Today's votes

Moved above the daily trackers, and collapsible. Collapsed, it becomes the
next three things still outstanding plus "and N more" — enough to act on
without the whole list taking the screen.

## 59. Four states, not two

> "Clearly distinguish pending daily goals, confirmed completion, missed
> goals and missing data."

A vote row had two looks: filled tick, or empty box. That made "I have not
got to this yet" indistinguishable from "I decided against it today".

| State | Box | Label |
|---|---|---|
| Done | filled mint tick | `auto` when it was ticked by logging the activity |
| Tiny Win | hollow electric dot | `tiny` |
| Skipped | dashed border, name struck through | `skipped` |
| Not yet | empty box | — |

Shape as well as colour, so the four survive a colourblind reader and a
greyscale screenshot, and each carries a screen-reader label.

A skip is an answer, so it no longer counts as something still to do: the
collapsed summary lists only genuinely pending votes, and the show/hide
control says "3 answered" rather than "3 done" when some of them were skips.
The denominator was deliberately left alone — `votesTotal` still counts every
scheduled habit — because excluding skips would let someone reach 100% by
skipping, and the struck-through row now explains the gap on its own.

Missing data stays distinct from a missed day in the seven-day strip too:
`isPast` separates "nothing recorded" (dashed) from "not finished yet".

## 60. Graphs

- Sparklines went from 76×18 to 104×26, which is enough to read a shape from.
- A single reading draws as a dot, not a line. A flat series draws at mid
  height. Isolated readings with gaps either side draw as dots rather than
  vanishing.
- With no history at all, the tile says so instead of drawing an empty axis.
- Every chart on Progress is now tappable through to the page it came from:
  calories and protein to `/food`, water to `/hydration`, walking and steps
  to `/move`, vote consistency to `/habits`, weight to `/weight`.
- Negative zero is gone from the weight tile. `buildWeightSummary` returns
  `change: null` when there is only one reading, so one weigh-in reads
  "Building a trend" rather than a change of zero; a change under 0.05 in the
  displayed unit reads "No change / Nd" rather than "−0.0".

## 61. Dismissing a recap

The weekly recap card can be dismissed once it has been read. Dismissing sets
`WeeklyRecap.dismissedAt` and takes the card off the dashboard only — the
recap itself is kept and stays readable from Progress. It is tidying, not
deleting.

## 62. The figures audit

`tests/sync.test.ts` is new and runs against a real database, because these
are joins and writes rather than arithmetic. It checks, end to end:

- Logging water ticks the hydration vote and marks it automatic; deleting one
  of two entries leaves it; deleting the last withdraws it; a vote ticked by
  hand survives having no log, because a deliberate tick is the person's own.
- A weigh-in ticks the weight vote and withdraws it on delete; one weigh-in
  yields `change: null`, not zero.
- Recording a pact day ticks its vote, and the streak, successful days,
  recorded days, money saved and items avoided all match the entries; removing
  the record withdraws all of it.
- The completion ring prefers votes over trackers, so the ring and the list
  below it can never disagree, and it never invents a denominator.
- The bell's count equals the number of unread items in the notification list,
  before and after reading one.
- Challenge day numbering is inclusive: `dayNumber + daysRemaining` equals
  `totalDays`, and the first day is day one.

32 checks, all passing.

## 63. Calorie, protein and hydration goals

The suggestion maths was already conservative: Mifflin-St Jeor, a 0.9 kg/week
ceiling, a deficit capped at a quarter of maintenance, absolute floors of
1,200 and 1,500 kcal, protein clamped to 60–220 g measured against goal weight
when that is lower, water clamped to 1.8–4 L. None of that changed.

Two real holes were found and closed:

1. **The recalculation path ignored the caveats entirely.** Onboarding
   correctly refuses to put a calorie target in front of a minor or someone
   pregnant or breastfeeding — but the "your details have changed, want to
   update your target?" offer on the Goals page passed no caveats at all, so
   it would have offered a deficit to exactly the people the wizard had
   protected. It now derives the same caveats.
2. **`LOW_BMI` was declared and never computed.** The caveat existed, with a
   message saying maintenance would be suggested instead, but nothing
   produced it, so someone already below the healthy range who asked to lose
   weight got a deficit. `caveatsFor` now derives it from height and weight,
   and `suggestCalories` returns maintenance when it is present.

`caveatsFor(profile, flags)` derives what it can — age from birth year, BMI
from height and weight — so the rules hold on every path, months after the
questions were asked, rather than only on the screen that asked them.
Pregnancy and breastfeeding cannot be derived, so `UserPreference`
gained `pregnantOrNursing` (additive, defaulted false, nothing rewritten) and
a toggle on the Goals page, since a person's circumstances change after
onboarding. While it is on, the app withholds its estimate entirely.

Nothing here changes a stored goal. The recalculation is still an offer with
a button, never an action.

## 64. How this was verified

- 32 new synchronisation checks against a real database; 70 energy checks,
  up from 46.
- The full suite: 20 + 17 + 15 + 70 + 63 + 66 + 48 + 32 + 107 + 31 + 125 + 28
  + 84 + 11 + 73 + 6 + 57 + 32 checks, all passing.
- 147 HTTP authorization checks against a server on a database migrated from
  empty, confirming the new settings field and recap action opened nothing.
- Both new migrations applied to a copy of the production-shaped database and
  replayed from empty. Both are additive: two nullable columns, one boolean
  with a default, one index. No data is rewritten or removed.
- `next lint` clean, `next build` clean.
- Driven in a real browser at 390×844: the four vote states side by side, the
  collapsed votes summary, the More group, the notification centre, the
  initials fallback for a missing profile picture.

## 65. Still outstanding

- The pregnancy toggle is self-declared and self-serve, as it should be, but
  nothing prompts anyone to revisit it. A yearly nudge may be worth it.
- The seven-day strip distinguishes "nothing recorded" from "not finished
  yet", but a day that was recorded and genuinely missed looks the same as a
  day that was partly done. A third treatment would make that clearer.
- Dismissed recaps are reachable from Progress but there is no "undismiss";
  the card does not come back once it has been put away.
