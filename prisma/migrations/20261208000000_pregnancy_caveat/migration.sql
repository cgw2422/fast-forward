-- Remembers the one caveat the app cannot work out for itself.
--
-- Age and BMI are derivable from figures already stored, so the minor and
-- low-BMI caveats hold on every path without being saved. Pregnancy and
-- breastfeeding are not derivable, and the answer given during onboarding was
-- previously thrown away -- which meant recalculating a calorie target months
-- later would offer a deficit to someone onboarding had correctly refused one.
--
-- Additive, defaulted, and nothing is rewritten: existing rows read false,
-- which is the same behaviour they have today.
ALTER TABLE "UserPreference"
  ADD COLUMN IF NOT EXISTS "pregnantOrNursing" BOOLEAN NOT NULL DEFAULT false;
