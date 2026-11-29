/**
 * Connecting two accounts that both already exist.
 *
 * Runs against a real database, because the rules that matter here — no
 * duplicate relationships, no request that grants itself access, a block that
 * actually cuts — are about rows, not about pure functions.
 *
 * Run with: npm run test:connections
 */
import { PrismaClient } from '@prisma/client';
import {
  acceptRequest,
  availableKinds,
  blockUser,
  cancelRequest,
  connectionState,
  declineRequest,
  findPeople,
  normaliseUsername,
  removeRelationship,
  sendRequest,
  setUsername,
  unblockUser,
} from '../src/lib/connections';
import { resolveAccess } from '../src/lib/authz';

const prisma = new PrismaClient();
let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(
    `  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`
  );
}

async function refuses(label: string, fn: () => Promise<unknown>, contains?: string) {
  try {
    await fn();
    failed += 1;
    console.log(`  FAIL  ${label}\n        it was allowed`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const ok = !contains || message.toLowerCase().includes(contains.toLowerCase());
    ok ? (passed += 1) : (failed += 1);
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        refused with "${message}"`}`);
  }
}

async function main() {
  const stamp = Date.now();
  const make = (tag: string, extra: Record<string, unknown> = {}) =>
    prisma.user.create({
      data: {
        email: `${tag}-${stamp}@t.test`,
        name: `${tag} Person`,
        passwordHash: 'x',
        timezone: 'America/Chicago',
        ...extra,
      },
    });

  const ana = await make('ana', { displayName: 'Ana', username: `ana${stamp}` });
  const ben = await make('ben', { displayName: 'Ben' });
  const cal = await make('cal', { displayName: 'Cal', discoverable: false });
  const dee = await make('dee', { displayName: 'Dee', findableByEmail: false });
  const ids = [ana.id, ben.id, cal.id, dee.id];

  console.log('Finding somebody who is already here');
  {
    const byName = await findPeople(ben.id, 'Ana');
    check('a discoverable person is found by name', byName[0]?.id, ana.id);
    check('and no email comes back with them', 'email' in (byName[0] ?? {}), false);

    const byHandle = await findPeople(ben.id, `ana${stamp}`);
    check('and by their handle', byHandle[0]?.matchedBy, 'username');

    check('somebody who opted out is not found by name', (await findPeople(ben.id, 'Cal')).length, 0);
    check(
      'but an exact email still reaches them',
      (await findPeople(ben.id, cal.email))[0]?.id,
      cal.id
    );
    check(
      'unless they turned that off too',
      (await findPeople(ben.id, dee.email)).length,
      0
    );
    check('a partial email finds nobody', (await findPeople(ben.id, 'dee-')).length, 0);
    check('one letter finds nobody', (await findPeople(ben.id, 'a')).length, 0);
    check('and you never find yourself', (await findPeople(ana.id, 'Ana')).length, 0);
  }

  console.log('\nA handle is a handle');
  {
    check('spaces and capitals are cleaned up', normaliseUsername('  BigMike '), 'bigmike');
    check('a leading at sign is dropped', normaliseUsername('@ana'), 'ana');
    check('one character is not enough', normaliseUsername('a'), null);
    check('and neither are spaces inside', normaliseUsername('big mike'), null);
    await refuses('a taken handle is refused', () => setUsername(ben.id, `ana${stamp}`), 'taken');
    check('a free one is kept', await setUsername(ben.id, `ben${stamp}`), `ben${stamp}`);
  }

  console.log('\nAsking to follow somebody');
  {
    const request = await sendRequest({ fromUserId: ana.id, toUserId: ben.id, kind: 'FOLLOW' });
    check('the request is pending', request.status, 'PENDING');
    check('and grants nothing by itself', await resolveAccess(ana.id, ben.id), null);

    await refuses(
      'asking twice is refused',
      () => sendRequest({ fromUserId: ana.id, toUserId: ben.id, kind: 'FOLLOW' }),
      'already asked'
    );
    await refuses(
      'and so is answering it in reverse',
      () => sendRequest({ fromUserId: ben.id, toUserId: ana.id, kind: 'BE_FOLLOWED' }),
      'already asked you'
    );

    // Ben decides what Ana may see — not Ana, and not the request.
    await acceptRequest(request.id, ben.id, { grantModules: ['POP_PACT', 'MILESTONES'] });
    const scope = await resolveAccess(ana.id, ben.id);
    check('now she can see his pacts', scope?.modules.has('POP_PACT'), true);
    check('and his milestones', scope?.modules.has('MILESTONES'), true);
    check('but not his walking', scope?.modules.has('WALKING'), false);
    check('and never his weight', scope?.modules.has('WEIGHT'), false);
    check('he cannot see her', await resolveAccess(ben.id, ana.id), null);

    await refuses(
      'and she cannot ask again',
      () => sendRequest({ fromUserId: ana.id, toUserId: ben.id, kind: 'FOLLOW' }),
      'already follow'
    );
  }

  console.log('\nTurning that into mutual support, without rebuilding it');
  {
    const state = await connectionState(ana.id, ben.id);
    check('she follows him', state.iFollow, true);
    check('he does not follow her', state.theyFollow, false);
    check('mutual is still on offer', availableKinds(state).includes('MUTUAL'), true);
    check('following is not', availableKinds(state).includes('FOLLOW'), false);

    const request = await sendRequest({
      fromUserId: ana.id,
      toUserId: ben.id,
      kind: 'MUTUAL',
      grantModules: ['POP_PACT'],
    });
    await acceptRequest(request.id, ben.id, { grantModules: ['POP_PACT', 'MILESTONES', 'WATER'] });

    const after = await connectionState(ana.id, ben.id);
    check('now it runs both ways', after.mutual, true);

    const hisView = await resolveAccess(ben.id, ana.id);
    check('he sees what she offered', hisView?.modules.has('POP_PACT'), true);
    check('and nothing she did not', hisView?.modules.has('WATER'), false);

    const herView = await resolveAccess(ana.id, ben.id);
    check('her side was updated, not duplicated', herView?.modules.has('WATER'), true);
    const rows = await prisma.familyRelationship.count({
      where: { OR: [{ ownerId: ana.id, viewerId: ben.id }, { ownerId: ben.id, viewerId: ana.id }] },
    });
    check('there are exactly two relationship rows', rows, 2);
  }

  console.log('\nAsking somebody to follow you');
  {
    const request = await sendRequest({
      fromUserId: cal.id,
      toUserId: ana.id,
      kind: 'BE_FOLLOWED',
      grantModules: ['TINY_WINS'],
    });
    check('nothing is granted yet', await resolveAccess(ana.id, cal.id), null);
    await acceptRequest(request.id, ana.id);
    const scope = await resolveAccess(ana.id, cal.id);
    check('she can now see what he offered', scope?.modules.has('TINY_WINS'), true);
    check('and only that', scope?.modules.has('POP_PACT'), false);
    check('he still cannot see her', await resolveAccess(cal.id, ana.id), null);
  }

  console.log('\nDeclining, cancelling and the rules around them');
  {
    const request = await sendRequest({ fromUserId: dee.id, toUserId: ana.id, kind: 'FOLLOW' });
    await declineRequest(request.id, ana.id);
    check('a declined request grants nothing', await resolveAccess(dee.id, ana.id), null);
    await refuses('and cannot be accepted afterwards', () => acceptRequest(request.id, ana.id));
    check(
      'asking again after a no is allowed',
      (await sendRequest({ fromUserId: dee.id, toUserId: ana.id, kind: 'FOLLOW' })).status,
      'PENDING'
    );

    const mine = await prisma.connectionRequest.findFirstOrThrow({
      where: { fromUserId: dee.id, toUserId: ana.id, status: 'PENDING' },
    });
    await refuses('somebody else cannot cancel it', () => cancelRequest(mine.id, ben.id));
    await refuses('nor can the recipient cancel it', () => cancelRequest(mine.id, ana.id));
    await cancelRequest(mine.id, dee.id);
    check('the sender can', (await connectionState(dee.id, ana.id)).outgoing.length, 0);

    const notMine = await sendRequest({ fromUserId: ben.id, toUserId: dee.id, kind: 'FOLLOW' });
    await refuses('and only the recipient may accept', () => acceptRequest(notMine.id, cal.id));
    await refuses('or decline', () => declineRequest(notMine.id, cal.id));
  }

  console.log('\nBlocking cuts everything');
  {
    await blockUser(ana.id, ben.id);
    check('the relationships are gone both ways', await resolveAccess(ana.id, ben.id), null);
    check('both ways', await resolveAccess(ben.id, ana.id), null);
    check('he cannot find her', (await findPeople(ben.id, 'Ana')).length, 0);
    check('she cannot find him', (await findPeople(ana.id, 'Ben')).length, 0);
    await refuses('and he cannot ask again', () =>
      sendRequest({ fromUserId: ben.id, toUserId: ana.id, kind: 'FOLLOW' })
    );
    await refuses('nor can she', () =>
      sendRequest({ fromUserId: ana.id, toUserId: ben.id, kind: 'FOLLOW' })
    );

    await unblockUser(ana.id, ben.id);
    check('unblocking makes them findable again', (await findPeople(ben.id, 'Ana')).length, 1);
    check('but does not restore the sharing', await resolveAccess(ana.id, ben.id), null);
  }

  console.log('\nLeaving, from either side');
  {
    const request = await sendRequest({ fromUserId: ben.id, toUserId: ana.id, kind: 'FOLLOW' });
    await acceptRequest(request.id, ana.id, { grantModules: ['POP_PACT'] });
    check('he follows her', (await connectionState(ben.id, ana.id)).iFollow, true);

    await removeRelationship(ben.id, ana.id, 'following');
    check('he can stop following', await resolveAccess(ben.id, ana.id), null);

    const again = await sendRequest({ fromUserId: ben.id, toUserId: ana.id, kind: 'FOLLOW' });
    await acceptRequest(again.id, ana.id, { grantModules: ['POP_PACT'] });
    await removeRelationship(ana.id, ben.id, 'follower');
    check('and she can remove a follower', await resolveAccess(ben.id, ana.id), null);
  }

  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
