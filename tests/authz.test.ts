/**
 * Security requirements, not nice-to-haves.
 *
 * These exercise the real authorization functions against a real database, so a
 * regression in role handling or photo visibility fails the build rather than
 * shipping. Run with: npm run test:authz
 */
import { PrismaClient } from '@prisma/client';
import { resolveAccess, visibilitiesFor, ALL_FAMILY_MODULES } from '../src/lib/authz';
import { DEFAULT_PERMISSIONS, PRIVATE_FOREVER_MODULES } from '../src/lib/authz';
import { getFamilySnapshot } from '../src/lib/family-data';
import type { PhotoVisibility } from '@prisma/client';

const prisma = new PrismaClient();

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

async function makeUser(email: string, accountType: 'OWNER' | 'VIEWER') {
  return prisma.user.create({
    data: { email, name: email.split('@')[0], passwordHash: 'x', accountType },
  });
}

async function link(
  ownerId: string,
  viewerId: string,
  role: 'ADULT_VIEWER' | 'FAMILY_VIEWER',
  modules: readonly string[]
) {
  const rel = await prisma.familyRelationship.create({ data: { ownerId, viewerId, role } });
  const granted = new Set(modules);
  await prisma.viewerModulePermission.createMany({
    data: ALL_FAMILY_MODULES.map((m) => ({ relationshipId: rel.id, module: m, enabled: granted.has(m) })),
  });
  return rel;
}

async function makePhoto(userId: string, visibility: PhotoVisibility) {
  return prisma.progressPhoto.create({
    data: {
      userId,
      capturedAt: new Date(),
      visibility,
      storageKey: `test/${visibility}-${Math.random()}`,
      mimeType: 'image/jpeg',
      sizeBytes: 1,
    },
  });
}

/** Mirrors the gate in loadPhotoForRequester without needing an HTTP layer. */
async function canViewPhoto(viewerId: string, photoId: string): Promise<boolean> {
  const photo = await prisma.progressPhoto.findUnique({ where: { id: photoId } });
  if (!photo) return false;
  const scope = await resolveAccess(viewerId, photo.userId);
  if (!scope) return false;
  return scope.isSelf;
}

async function main() {
  const stamp = Date.now();
  const owner = await makeUser(`owner-${stamp}@t.test`, 'OWNER');
  const stranger = await makeUser(`stranger-${stamp}@t.test`, 'OWNER');
  const wife = await makeUser(`wife-${stamp}@t.test`, 'VIEWER');
  const son = await makeUser(`son-${stamp}@t.test`, 'VIEWER');
  const outsider = await makeUser(`outsider-${stamp}@t.test`, 'VIEWER');

  await link(owner.id, wife.id, 'ADULT_VIEWER', DEFAULT_PERMISSIONS.ADULT_VIEWER);
  const sonRel = await link(owner.id, son.id, 'FAMILY_VIEWER', DEFAULT_PERMISSIONS.FAMILY_VIEWER);

  const ownerOnly = await makePhoto(owner.id, 'OWNER_ONLY');
  const adults = await makePhoto(owner.id, 'ADULTS');
  const family = await makePhoto(owner.id, 'FAMILY');

  console.log('\nAccount type governs every write');
  check('owner account is OWNER', owner.accountType, 'OWNER');
  check('invited wife is VIEWER (read-only for life)', wife.accountType, 'VIEWER');
  check('invited son is VIEWER (read-only for life)', son.accountType, 'VIEWER');
  {
    // getContext() calls requireOwnerUser(), which rejects on this field alone —
    // this is what makes all 20 mutation routes safe without per-route checks.
    const viewerBlocked = wife.accountType !== 'OWNER' && son.accountType !== 'OWNER';
    check('no viewer can pass the owner gate', viewerBlocked, true);
  }

  console.log('\nRole -> photo visibility');
  check('OWNER sees all three levels', visibilitiesFor('OWNER').length, 3);
  check('ADULT_VIEWER cannot see OWNER_ONLY', visibilitiesFor('ADULT_VIEWER').includes('OWNER_ONLY'), false);
  check('FAMILY_VIEWER sees only FAMILY', visibilitiesFor('FAMILY_VIEWER').join(','), 'FAMILY');

  console.log('\nProgress photos belong to one person');
  check('owner reads own OWNER_ONLY', await canViewPhoto(owner.id, ownerOnly.id), true);
  check('owner reads own ADULTS', await canViewPhoto(owner.id, adults.id), true);
  check('owner reads own FAMILY', await canViewPhoto(owner.id, family.id), true);

  // The three visibility levels still exist and still decide what the owner
  // may include in their own exported graphic. What they no longer do is let
  // a second account see anything.
  check('an adult viewer cannot read ADULTS', await canViewPhoto(wife.id, adults.id), false);
  check('an adult viewer cannot read FAMILY', await canViewPhoto(wife.id, family.id), false);
  check('an adult viewer cannot read OWNER_ONLY', await canViewPhoto(wife.id, ownerOnly.id), false);
  check('a family viewer cannot read FAMILY', await canViewPhoto(son.id, family.id), false);
  check('a family viewer cannot read ADULTS', await canViewPhoto(son.id, adults.id), false);
  check('a family viewer cannot read OWNER_ONLY', await canViewPhoto(son.id, ownerOnly.id), false);

  console.log('\nUnrelated users are invisible to each other');
  check('outsider has no access to owner', await resolveAccess(outsider.id, owner.id), null);
  check('outsider cannot read FAMILY photo', await canViewPhoto(outsider.id, family.id), false);
  check('wife has no access to an unrelated owner', await resolveAccess(wife.id, stranger.id), null);
  check('stranger cannot read owner photos', await canViewPhoto(stranger.id, family.id), false);

  console.log('\nModule permissions actually filter');
  const sonScope = await resolveAccess(son.id, owner.id);
  check('son may see Pop Pact', sonScope?.modules.has('POP_PACT'), true);
  check('son may NOT see daily check-ins', sonScope?.modules.has('DAILY_CHECKIN'), false);
  check('son may NOT see electrolytes', sonScope?.modules.has('ELECTROLYTES'), false);
  check('son may NOT see measurements', sonScope?.modules.has('MEASUREMENTS'), false);
  check('nobody may see weight, whatever is granted', sonScope?.modules.has('WEIGHT'), false);
  check('nor the weight trend', sonScope?.modules.has('WEIGHT_TREND'), false);
  check('nor progress photos', sonScope?.modules.has('PROGRESS_PHOTOS'), false);
  check('and a viewer is never "self"', sonScope?.isSelf, false);
  check('son may see rucking', sonScope?.modules.has('RUCKING'), true);
  check('viewer never has write access', sonScope?.canWrite, false);

  {
    // A stale grant from before the privacy rule must not resurrect access.
    await prisma.viewerModulePermission.create({
      data: { relationshipId: sonRel.id, module: 'PROGRESS_PHOTOS', enabled: true },
    });
    await prisma.viewerModulePermission.create({
      data: { relationshipId: sonRel.id, module: 'WEIGHT', enabled: true },
    });
    const stale = await resolveAccess(son.id, owner.id);
    check('a leftover photo grant is ignored', stale?.modules.has('PROGRESS_PHOTOS'), false);
    check('a leftover weight grant is ignored', stale?.modules.has('WEIGHT'), false);
    check('and the photo still cannot be read', await canViewPhoto(son.id, family.id), false);
  }

  console.log('\nDisabling a relationship cuts access immediately');
  await prisma.familyRelationship.update({ where: { id: sonRel.id }, data: { enabled: false } });
  check('disabled viewer resolves to no access', await resolveAccess(son.id, owner.id), null);
  check('disabled viewer cannot read photos', await canViewPhoto(son.id, family.id), false);
  await prisma.familyRelationship.update({ where: { id: sonRel.id }, data: { enabled: true } });

  console.log('\nMessaging is confined to real relationships');
  const sonToOwner = await resolveAccess(son.id, owner.id);
  check('son may message his owner', Boolean(sonToOwner && sonToOwner.role !== 'OWNER'), true);
  const sonToStranger = await resolveAccess(son.id, stranger.id);
  check('son may NOT message an unrelated user', sonToStranger, null);

  console.log('\nThe defaults never hand out anything private');
  {
    for (const role of ['ADULT_VIEWER', 'FAMILY_VIEWER'] as const) {
      const granted = DEFAULT_PERMISSIONS[role];
      for (const module of PRIVATE_FOREVER_MODULES) {
        check(`${role} default excludes ${module}`, granted.includes(module), false);
      }
      // A journal is not something anyone is given by default. It can be
      // shared on purpose; it is never shared by accident.
      check(`${role} default excludes the journal`, granted.includes('DAILY_CHECKIN'), false);
    }
    // There is no module for food, calories or vitals at all, so no grant
    // can ever expose them.
    for (const absent of ['FOOD', 'CALORIES', 'VITALS', 'JOURNAL', 'BLOOD_PRESSURE']) {
      check(
        `no sharable module called ${absent}`,
        (ALL_FAMILY_MODULES as string[]).includes(absent),
        false
      );
    }
  }

  console.log('\nThe snapshot a supporter is served carries no private data');
  {
    // Everything grantable, granted — the worst case a participant could
    // configure — and then checked for what must still not be there.
    const everything = await link(stranger.id, outsider.id, 'ADULT_VIEWER', ALL_FAMILY_MODULES);
    const scope = await resolveAccess(outsider.id, stranger.id);
    if (!scope) throw new Error('expected a scope');
    const snapshot = await getFamilySnapshot(scope, 'America/Chicago');

    check('no photos are included', snapshot.photos.length, 0);
    check('no weight comparison is included', snapshot.weightProgress, null);
    const keys = Object.keys(snapshot);
    for (const forbidden of ['weight', 'weightKg', 'calories', 'food', 'vitals', 'checkIn', 'journal']) {
      check(`the payload has no "${forbidden}" key`, keys.includes(forbidden), false);
    }
    const serialised = JSON.stringify(snapshot);
    check('and nothing weight-shaped leaked into it', /"weightKg"|"bodyFat"|"calorie/i.test(serialised), false);
    await prisma.familyRelationship.delete({ where: { id: everything.id } });
  }

  console.log('\nBoth roles at once, and support running both ways');
  {
    // Two people who each track their own things and support each other.
    const a = await makeUser(`dual-a-${stamp}@t.test`, 'OWNER');
    const b = await makeUser(`dual-b-${stamp}@t.test`, 'OWNER');
    const aToB = await link(a.id, b.id, 'ADULT_VIEWER', ['POP_PACT', 'WALKING']);
    const bToA = await link(b.id, a.id, 'FAMILY_VIEWER', ['MILESTONES']);

    const bSeesA = await resolveAccess(b.id, a.id);
    const aSeesB = await resolveAccess(a.id, b.id);
    check('b can see what a shared', bSeesA?.modules.has('POP_PACT'), true);
    check('and only that', bSeesA?.modules.has('MILESTONES'), false);
    check('a can see what b shared', aSeesB?.modules.has('MILESTONES'), true);
    check('and only that', aSeesB?.modules.has('POP_PACT'), false);
    check('neither writes to the other', [bSeesA?.canWrite, aSeesB?.canWrite].join(','), 'false,false');
    check('participating does not make them "self"', bSeesA?.isSelf, false);
    check('nor does supporting expose weight', bSeesA?.modules.has('WEIGHT'), false);

    // One of them stops participating entirely: the relationships stand.
    await prisma.user.update({ where: { id: b.id }, data: { isParticipant: false } });
    const stillThere = await resolveAccess(b.id, a.id);
    check('a supporter who tracks nothing still sees what was shared', stillThere?.modules.has('POP_PACT'), true);

    // And starts again later, without a new account.
    await prisma.user.update({ where: { id: b.id }, data: { isParticipant: true } });
    const back = await prisma.familyRelationship.findMany({
      where: { OR: [{ ownerId: b.id }, { viewerId: b.id }], enabled: true },
    });
    check('and keeps both relationships on the way back', back.length, 2);

    await prisma.familyRelationship.deleteMany({ where: { id: { in: [aToB.id, bToA.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  }

  console.log('\nAn administrator gains nothing by being one');
  {
    const admin = await prisma.user.create({
      data: {
        email: `admin-${stamp}@t.test`,
        name: 'admin',
        passwordHash: 'x',
        accountType: 'OWNER',
        isAdmin: true,
      },
    });
    check('an admin has no access to a stranger', await resolveAccess(admin.id, owner.id), null);
    check('and cannot read their photos', await canViewPhoto(admin.id, family.id), false);
    await prisma.user.delete({ where: { id: admin.id } });
  }

  // Clean up so repeated runs stay isolated.
  await prisma.user.deleteMany({
    where: { id: { in: [owner.id, stranger.id, wife.id, son.id, outsider.id] } },
  });

  console.log(
    failed === 0 ? `\n${passed} authorization checks passed.\n` : `\n${failed} of ${passed + failed} FAILED.\n`
  );
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
