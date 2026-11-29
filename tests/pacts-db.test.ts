/**
 * Pact behaviour that needs a real database: the migration path for days
 * recorded before entries existed.
 *
 * Run with: npm run test:pacts-db (needs --conditions=react-server, because
 * pacts.ts is server-only).
 */
import { PrismaClient } from '@prisma/client';
import { carryForwardDayTotal, recomputeDay, summarisePact } from '../src/lib/pacts';

const prisma = new PrismaClient();
let passed = 0;
let failed = 0;
const check = (label: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` — got ${actual}, want ${expected}`}`);
};

async function main() {
  try {
    // Its own account, so the suite never touches anybody's real data.
    const stamp = Date.now();
    const user = await prisma.user.create({
      data: {
        email: `pacts-db-${stamp}@t.test`,
        name: 'Pacts DB',
        passwordHash: 'x',
        timezone: 'America/Chicago',
      },
    });
    const day = new Date('2026-11-20T00:00:00.000Z');

    const pact = await prisma.pact.create({
      data: {
        userId: user.id,
        name: 'Legacy drinks',
        habitKey: 'ENERGY_DRINKS',
        goblinName: 'The Buzz Goblin',
        goblinStyle: 'CAN',
        mode: 'REDUCE',
        startDate: new Date('2026-11-01T00:00:00.000Z'),
        streakStart: new Date('2026-11-01T00:00:00.000Z'),
        limitAmount: 2,
        targetAmount: 2,
        unit: 'DRINKS',
        baselineAmount: 4,
        costPerItem: 3,
        trackMoney: true,
      },
    });

    // A day as the old code wrote it: a total, no entries.
    await prisma.pactDay.create({
      data: {
        pactId: pact.id,
        date: day,
        status: 'WITHIN_LIMIT',
        itemsConsumed: 2,
        baselinePerDay: 4,
        costPerItem: 3,
      },
    });

    const before = await summarisePact(pact, 'America/Chicago');
    check('the old day is counted', before.days.find((d) => d.date === '2026-11-20')?.itemsConsumed, 2);

    // Now somebody logs one more on that day, the new way.
    await carryForwardDayTotal(pact, day);
    await prisma.pactEntry.create({ data: { pactId: pact.id, date: day, amount: 1 } });
    await recomputeDay(pact, day, 'America/Chicago');

    const after = await summarisePact(pact, 'America/Chicago');
    const row = after.days.find((d) => d.date === '2026-11-20');
    check('the earlier total was kept, not replaced', row?.itemsConsumed, 3);
    check('and the day is judged on the new total', row?.status, 'SLIP');

    const entries = await prisma.pactEntry.findMany({
      where: { pactId: pact.id },
      orderBy: { amount: 'asc' },
    });
    check('there are two entries now', entries.length, 2);
    check(
      'the carried one says where it came from',
      entries[1]?.note,
      'Recorded before this was itemised'
    );

    // Deleting the new entry leaves the carried total behind, not an empty day.
    await prisma.pactEntry.delete({ where: { id: entries[0]!.id } });
    await recomputeDay(pact, day, 'America/Chicago');
    const back = await summarisePact(pact, 'America/Chicago');
    check(
      'removing the new entry returns the original total',
      back.days.find((d) => d.date === '2026-11-20')?.itemsConsumed,
      2
    );

    await prisma.pact.delete({ where: { id: pact.id } });
    await prisma.user.delete({ where: { id: user.id } });
  } catch (error) {
    failed += 1;
    console.log('ERROR', error instanceof Error ? error.message : String(error));
  } finally {
    await prisma.$disconnect();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
