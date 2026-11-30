/**
 * End-to-end authorization tests against a running server.
 *
 * The unit tests in authz.test.ts prove the rules; this proves the wiring —
 * that every route actually enforces them over HTTP, including ones a viewer
 * might reach by guessing an id or URL.
 *
 * Point it at a server running on a THROWAWAY database. The suite creates its
 * own accounts: the first one bootstraps as administrator (the path a fresh
 * install takes), which it then uses to open registration for the rest.
 *
 *   createdb ff_test
 *   DATABASE_URL=postgresql://.../ff_test npm run build && npm start &
 *   BASE_URL=http://localhost:3000 npm run test:http
 */
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

type Jar = { cookie: string };

async function call(
  path: string,
  init: RequestInit & { jar?: Jar } = {}
): Promise<{ status: number; body: string; setCookie: string | null }> {
  const headers = new Headers(init.headers);
  if (init.jar?.cookie) headers.set('cookie', init.jar.cookie);
  const response = await fetch(`${BASE}${path}`, { ...init, headers, redirect: 'manual' });
  return {
    status: response.status,
    body: await response.text().catch(() => ''),
    setCookie: response.headers.get('set-cookie'),
  };
}

async function patchJson(path: string, data: unknown, jar?: Jar) {
  return call(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    jar,
  });
}

async function postJson(path: string, data: unknown, jar?: Jar) {
  return call(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    jar,
  });
}

async function signup(email: string, name: string, inviteCode?: string): Promise<Jar> {
  const result = await postJson('/api/auth/signup', {
    email,
    password: 'password123',
    name,
    ...(inviteCode ? { inviteCode } : {}),
  });
  const cookie = (result.setCookie ?? '').split(';')[0];
  const jar = { cookie };
  // Every app page sends an un-onboarded account to the setup wizard, so the
  // suite completes setup the way the wizard does before testing anything
  // behind it. This exercises the onboarding API on the way past.
  if (cookie) await finishSetup(jar);
  return jar;
}

/** Marks setup complete, leaving capabilities exactly as the invite set them. */
async function finishSetup(jar: Jar): Promise<void> {
  const loaded = await call('/api/onboarding', { jar });
  const role = JSON.parse(loaded.body || '{}')?.draft?.role ?? 'PARTICIPANT';
  await postJson('/api/onboarding', { action: 'complete', draft: { step: 8, role } }, jar);
}

/** A tiny but structurally valid JPEG, enough to pass content sniffing. */
const JPEG = Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffdb004300' +
    '08'.repeat(64) +
    'ffc0000b080001000101011100ffc40014000100000000000000000000000000000000ffda0008010100003f00d2cf20ffd9',
  'hex'
);

async function uploadPhoto(jar: Jar, visibility: string): Promise<string> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(JPEG)], { type: 'image/jpeg' }), 'p.jpg');
  form.append('visibility', visibility);
  form.append('angle', 'FRONT');
  const response = await call('/api/photos', { method: 'POST', body: form, jar });
  return JSON.parse(response.body).photoId as string;
}

async function main() {
  const stamp = Date.now();
  console.log(`\nAuthorization over HTTP — ${BASE}\n`);

  // The first account on an empty instance becomes the administrator.
  const root = await signup(`root${stamp}@t.test`, 'Root Admin');
  if (!root.cookie) {
    console.error(
      '\nThe first signup was refused, so this is not an empty database.\n' +
        'Run the server against a throwaway database and try again.\n'
    );
    process.exit(1);
  }
  console.log('Bootstrap');
  check(
    'the first account becomes an administrator',
    (await postJson('/api/admin', { action: 'set_registration', open: true }, root)).status,
    200
  );
  check(
    'a second account is not an administrator by default',
    (await postJson('/api/admin', { action: 'set_registration', open: true }, await signup(`n${stamp}@t.test`, 'Nobody'))).status,
    404
  );

  const owner = await signup(`o${stamp}@t.test`, 'Owner');
  const outsider = await signup(`x${stamp}@t.test`, 'Other Owner');

  const inviteAdult = JSON.parse(
    (await postJson('/api/family', { action: 'invite', name: 'Adult', role: 'ADULT_VIEWER' }, owner)).body
  ).code as string;
  const inviteFamily = JSON.parse(
    (await postJson('/api/family', { action: 'invite', name: 'Kid', role: 'FAMILY_VIEWER' }, owner)).body
  ).code as string;

  const adult = await signup(`a${stamp}@t.test`, 'Adult', inviteAdult);
  const kid = await signup(`k${stamp}@t.test`, 'Kid', inviteFamily);

  console.log('Invites');
  check('an invite code works exactly once', (await signup(`z${stamp}@t.test`, 'Z', inviteAdult)).cookie, '');

  console.log('\nViewers cannot write health data (403 at the owner gate)');
  const writes: [string, string, unknown][] = [
    ['start a fast', '/api/fast', { action: 'start' }],
    ['log water', '/api/water', { amount: 16, unit: 'OZ' }],
    ['log electrolytes', '/api/electrolytes', { name: 'x', servings: 1 }],
    ['log weight', '/api/weight', { weight: 200 }],
    ['log a walk', '/api/walk', { minutes: 30 }],
    ['log a ruck', '/api/ruck', { packWeight: 20, durationMinutes: 30 }],
    ['create a habit', '/api/habits', { name: 'x' }],
    ['complete a habit', '/api/habits/complete', { habitId: 'x', status: 'DONE' }],
    ['log a workout', '/api/workouts', { name: 'x', exercises: [] }],
    ['create a pact', '/api/pacts', { action: 'create', name: 'x', goblinName: 'g' }],
    ['submit a check-in', '/api/checkin', { energy: 1 }],
    ['add a refeed entry', '/api/refeed', { meal: 'x' }],
    ['manage family', '/api/family', { action: 'invite', name: 'Z', role: 'ADULT_VIEWER' }],
  ];
  for (const [label, path, payload] of writes) {
    check(`FAMILY_VIEWER cannot ${label}`, (await postJson(path, payload, kid)).status, 403);
  }
  check('ADULT_VIEWER cannot log water', (await postJson('/api/water', { amount: 8, unit: 'OZ' }, adult)).status, 403);
  check('ADULT_VIEWER cannot log a ruck', (await postJson('/api/ruck', { packWeight: 5, durationMinutes: 5 }, adult)).status, 403);
  const patchSettings = async (jar: Jar, body: Record<string, unknown>) =>
    (await call('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      jar,
    })).status;
  check(
    'a supporter CAN rename their own account',
    await patchSettings(adult, { section: 'profile', name: 'Renamed' }),
    200
  );
  check(
    'a supporter cannot change tracking preferences',
    await patchSettings(adult, { section: 'preferences', dailyWater: 100 }),
    403
  );
  check(
    'a supporter cannot change notification settings',
    await patchSettings(adult, { section: 'notifications', waterEnabled: false }),
    403
  );
  check(
    'a supporter cannot switch tracking modules on',
    await patchSettings(adult, { section: 'modules', modules: [{ module: 'CALORIES', enabled: true }] }),
    403
  );
  check('owner CAN log water', (await postJson('/api/water', { amount: 16, unit: 'OZ' }, owner)).status, 200);

  console.log('\nPhoto visibility');
  const ownerOnly = await uploadPhoto(owner, 'OWNER_ONLY');
  const adults = await uploadPhoto(owner, 'ADULTS');
  const family = await uploadPhoto(owner, 'FAMILY');

  const fetchPhoto = async (jar: Jar | undefined, id: string) =>
    (await call(`/api/photos/${id}/file`, jar ? { jar } : {})).status;

  check('owner reads OWNER_ONLY', await fetchPhoto(owner, ownerOnly), 200);
  check('owner reads ADULTS', await fetchPhoto(owner, adults), 200);
  // Photo visibility levels still exist, and still govern what the owner can
  // put in their own exported graphics. What changed is that no second
  // account passes the check at any level.
  check('ADULT_VIEWER 404s on ADULTS', await fetchPhoto(adult, adults), 404);
  check('ADULT_VIEWER 404s on FAMILY', await fetchPhoto(adult, family), 404);
  check('ADULT_VIEWER 404s on OWNER_ONLY', await fetchPhoto(adult, ownerOnly), 404);
  check('FAMILY_VIEWER 404s on FAMILY', await fetchPhoto(kid, family), 404);
  check('FAMILY_VIEWER 404s on ADULTS', await fetchPhoto(kid, adults), 404);
  check('FAMILY_VIEWER 404s on OWNER_ONLY', await fetchPhoto(kid, ownerOnly), 404);
  check('unrelated owner 404s on FAMILY', await fetchPhoto(outsider, family), 404);
  check('signed-out request is rejected', await fetchPhoto(undefined, family), 401);

  console.log('\nWeight and progress photos are private to their owner');
  {
    // The owner granted everything the UI still offers; these were removed
    // from the catalogue entirely, so granting them is not even expressible.
    const granted = await postJson(
      '/api/family',
      {
        action: 'set_permissions',
        relationshipId: 'nonexistent',
        permissions: [{ module: 'WEIGHT', enabled: true }],
      },
      owner
    );
    check('WEIGHT is no longer a grantable module', granted.status, 422);

    const photoGrant = await postJson(
      '/api/family',
      {
        action: 'set_permissions',
        relationshipId: 'nonexistent',
        permissions: [{ module: 'PROGRESS_PHOTOS', enabled: true }],
      },
      owner
    );
    check('PROGRESS_PHOTOS is no longer grantable either', photoGrant.status, 422);

    // Even with a relationship in place and every grantable module on, a
    // viewer cannot reach a photo by its id.
    check('ADULT_VIEWER cannot fetch a FAMILY photo', await fetchPhoto(adult, family), 404);
    check('ADULT_VIEWER cannot fetch an ADULTS photo', await fetchPhoto(adult, adults), 404);
    check('FAMILY_VIEWER cannot fetch a FAMILY photo', await fetchPhoto(kid, family), 404);
    check('the owner still can', await fetchPhoto(owner, family), 200);
    check('an administrator cannot', await fetchPhoto(root, family), 404);

    // Nor can they see weight anywhere it used to appear.
    const dashboard = await call('/people', { jar: adult });
    check('/people sends a supporter to the person they follow', dashboard.status, 307);
    const ownerIdForDash = JSON.parse(
      (await call('/api/family/whoami', { jar: owner })).body || '{}'
    ).id as string;
    const personPage = await call(`/people/${ownerIdForDash}`, { jar: adult });
    check('the supporter dashboard loads', personPage.status, 200);
    check(
      'and mentions no weight figure',
      /lbs? down|kg down|weight lost/i.test(personPage.body),
      false
    );
  }

  console.log('\nViewers cannot change photos');
  const patchPhoto = async (jar: Jar, id: string, body: Record<string, unknown>) =>
    (await call('/api/photos', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...body }),
      jar,
    })).status;
  check('FAMILY_VIEWER cannot change visibility', await patchPhoto(kid, adults, { visibility: 'FAMILY' }), 403);
  check('ADULT_VIEWER cannot change visibility', await patchPhoto(adult, ownerOnly, { visibility: 'ADULTS' }), 403);
  check(
    'FAMILY_VIEWER cannot delete a photo',
    (await call(`/api/photos?id=${family}`, { method: 'DELETE', jar: kid })).status,
    403
  );

  console.log('\nMessaging stays inside the family');
  const ownerId = JSON.parse((await call('/api/family/whoami', { jar: owner })).body || '{}').id as
    | string
    | undefined;
  if (ownerId) {
    check('viewer may message their owner', (await postJson('/api/family/messages', { ownerId, body: 'hi' }, kid)).status, 200);
    check(
      'unrelated user cannot be messaged',
      (await postJson('/api/family/messages', { ownerId: 'nonexistent', body: 'spam' }, kid)).status,
      404
    );
  }

  console.log('\nViewers cannot escalate their own access');
  check(
    'viewer cannot grant themselves a module',
    (await postJson(
      '/api/family',
      { action: 'set_permissions', relationshipId: 'any', permissions: [{ module: 'DAILY_CHECKIN', enabled: true }] },
      kid
    )).status,
    403
  );
  check(
    'viewer cannot promote their own role',
    (await postJson('/api/family', { action: 'set_role', relationshipId: 'any', role: 'ADULT_VIEWER' }, kid)).status,
    403
  );
  check(
    'an owner cannot touch another owner’s relationships',
    (await postJson('/api/family', { action: 'set_role', relationshipId: 'any', role: 'ADULT_VIEWER' }, outsider)).status,
    404
  );

  console.log('\nNew modules refuse supporters the same way');
  const newWrites: [string, string, unknown][] = [
    ['log food', '/api/food', { kind: 'adhoc', name: 'x', calories: 100, slot: 'SNACK', servings: 1 }],
    ['save a library food', '/api/food/library', { name: 'x', calories: 100 }],
    ['log blood pressure', '/api/vitals', { kind: 'blood_pressure', systolic: 120, diastolic: 80 }],
    ['log sleep', '/api/vitals', { kind: 'sleep', minutes: 420 }],
    ['log glucose', '/api/vitals', { kind: 'glucose', value: 95, unit: 'MGDL' }],
    ['log ketones', '/api/vitals', { kind: 'ketones', mmol: 1.2 }],
    ['log a measurement', '/api/vitals', { kind: 'measurement', name: 'Waist', value: 36, unit: 'in' }],
    ['post a community update', '/api/community', { action: 'post', body: 'hello' }],
  ];
  for (const [label, path, payload] of newWrites) {
    check(`a supporter cannot ${label}`, (await postJson(path, payload, kid)).status, 403);
  }
  check(
    'a supporter cannot reorder a dashboard they do not have',
    (await call('/api/dashboard', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cards: [{ key: 'water', visible: false }] }),
      jar: kid,
    })).status,
    403
  );
  check('a supporter cannot export tracking data', (await call('/api/export', { jar: kid })).status, 403);
  check('a supporter cannot download a report', (await call('/api/reports', { jar: kid })).status, 403);

  console.log('\nAdministration is separate from data access');
  check(
    'a participant is not an administrator',
    (await postJson('/api/admin', { action: 'invite', kind: 'PARTICIPANT', name: 'X' }, owner)).status,
    404
  );
  check(
    'a supporter is not an administrator',
    (await postJson('/api/admin', { action: 'invite', kind: 'SUPPORTER', name: 'Y' }, kid)).status,
    404
  );
  check('the admin dashboard 404s for a non-administrator', (await call('/admin', { jar: owner })).status, 404);
  check('the administrator can open it', (await call('/admin', { jar: root })).status, 200);
  check(
    'an administrator does not inherit access to a private photo',
    await fetchPhoto(root, ownerOnly),
    404
  );
  check(
    'an administrator does not inherit access to a shared photo',
    await fetchPhoto(root, family),
    404
  );

  console.log('\nChallenges are membership-gated');
  const challengeId = JSON.parse(
    (await postJson('/api/challenges', { action: 'create', name: 'Test', startDate: '2026-01-01', endDate: '2026-03-31' }, owner)).body
  ).challengeId as string | undefined;
  check('an owner can create a challenge', typeof challengeId === 'string', true);
  if (challengeId) {
    check(
      'an outsider cannot change someone else\u2019s challenge',
      (await postJson('/api/challenges', { action: 'update', id: challengeId, name: 'Hijacked' }, outsider)).status,
      404
    );
    check(
      'an outsider cannot set goals in it',
      (await postJson('/api/challenges', { action: 'set_goals', id: challengeId, calorieGoal: 800 }, outsider)).status,
      404
    );
    check('an outsider sees a 404 on the detail page', (await call(`/challenges/${challengeId}`, { jar: outsider })).status, 404);
  }

  console.log('\nCommunity posts respect relationships');
  const updateId = JSON.parse(
    (await postJson('/api/community', { action: 'post', body: 'Walked tonight', visibility: 'SUPPORTERS' }, owner)).body
  ).updateId as string | undefined;
  if (updateId) {
    check(
      'an unrelated account cannot react to it',
      (await postJson('/api/community', { action: 'react', updateId, emoji: '\ud83d\udc4f' }, outsider)).status,
      404
    );
    check(
      'an unrelated account cannot comment on it',
      (await postJson('/api/community', { action: 'comment', updateId, body: 'hi' }, outsider)).status,
      404
    );
    check(
      'a supporter CAN react to someone they follow',
      (await postJson('/api/community', { action: 'react', updateId, emoji: '\ud83d\udc4f' }, kid)).status,
      200
    );
    check(
      'an unrelated account cannot delete it',
      (await postJson('/api/community', { action: 'delete', updateId }, outsider)).status,
      404
    );
  }

  console.log('\nPacts belong to one person');
  {
    const made = JSON.parse(
      (await postJson(
        '/api/pacts',
        { action: 'create', name: 'No soda', goblinName: 'Goblin', habitKey: 'SODA' },
        owner
      )).body
    );
    check('an owner can create a pact', typeof made.pactId, 'string');

    if (made.pactId) {
      check(
        'an outsider cannot record a day on it',
        (await postJson('/api/pacts', { action: 'record_day', id: made.pactId }, outsider)).status,
        404
      );
      check(
        'nor edit it',
        (await postJson('/api/pacts', { action: 'update', id: made.pactId, name: 'Hijacked' }, outsider)).status,
        404
      );
      check(
        'nor delete it',
        (await postJson('/api/pacts', { action: 'delete', id: made.pactId }, outsider)).status,
        404
      );
      check(
        'a supporter cannot create one at all',
        (await postJson('/api/pacts', { action: 'create', name: 'x', goblinName: 'g' }, kid)).status,
        403
      );
      check('an outsider sees a 404 on the pact page', (await call(`/pacts/${made.pactId}`, { jar: outsider })).status, 404);
    }
  }

  console.log('\nPact entries are as private as the pact');
  {
    const mine = JSON.parse(
      (await postJson(
        '/api/pacts',
        {
          action: 'create',
          name: 'Social media',
          goblinName: 'Scroll',
          habitKey: 'SOCIAL_MEDIA',
          mode: 'REDUCE',
          unit: 'MINUTES',
          targetAmount: 30,
        },
        owner
      )).body
    );
    check('an owner can create a limit pact', typeof mine.pactId, 'string');

    if (mine.pactId) {
      check(
        'the owner can log an amount',
        (await postJson('/api/pacts', { action: 'add_entry', id: mine.pactId, amount: 15 }, owner)).status,
        200
      );
      check(
        'an outsider cannot log one',
        (await postJson('/api/pacts', { action: 'add_entry', id: mine.pactId, amount: 15 }, outsider)).status,
        404
      );
      check(
        // 403 at the participation gate, before any pact is looked up: the
        // answer is the same whether or not this pact exists.
        'a supporter is stopped at the gate',
        (await postJson('/api/pacts', { action: 'add_entry', id: mine.pactId, amount: 15 }, kid)).status,
        403
      );
      check(
        'nor edit an entry by guessing an id',
        (await postJson(
          '/api/pacts',
          { action: 'edit_entry', id: mine.pactId, entryId: 'made-up', amount: 1 },
          outsider
        )).status,
        404
      );
      check(
        'nor delete one',
        (await postJson(
          '/api/pacts',
          { action: 'delete_entry', id: mine.pactId, entryId: 'made-up' },
          outsider
        )).status,
        404
      );
    }
  }

  console.log('\nEncouragement follows the same relationship rule');
  {
    const ownerSelf = JSON.parse((await call('/api/family/whoami', { jar: owner })).body || '{}');
    if (ownerSelf.id) {
      const sent = await postJson(
        '/api/family/messages',
        { ownerId: ownerSelf.id, body: 'Keep showing up!', kind: 'ENCOURAGEMENT' },
        kid
      );
      check('a supporter may encourage the person they support', sent.status, 200);
      check(
        'an outsider may not',
        (await postJson(
          '/api/family/messages',
          { ownerId: ownerSelf.id, body: 'Keep showing up!', kind: 'ENCOURAGEMENT' },
          outsider
        )).status,
        404
      );
      check(
        'and an empty note is refused',
        (await postJson(
          '/api/family/messages',
          { ownerId: ownerSelf.id, body: '   ', kind: 'ENCOURAGEMENT' },
          kid
        )).status,
        422
      );

      const messageId = JSON.parse(sent.body || '{}').messageId as string | undefined;
      if (messageId) {
        check(
          'the recipient can say thank you',
          (await patchJson(
            '/api/family/messages',
            { action: 'acknowledge', messageId, reaction: '❤️' },
            owner
          )).status,
          200
        );
        check(
          'but only with one of the offered reactions',
          (await patchJson(
            '/api/family/messages',
            { action: 'acknowledge', messageId, reaction: '💩' },
            owner
          )).status,
          422
        );
        check(
          'and the sender cannot acknowledge their own note',
          (await patchJson(
            '/api/family/messages',
            { action: 'acknowledge', messageId, reaction: '❤️' },
            kid
          )).status,
          404
        );
      }
    }
  }

  console.log('\nResetting only ever touches your own data');
  {
    check(
      'the wrong password is refused',
      (await postJson('/api/reset', { confirm: 'RESET', password: 'wrong' }, outsider)).status,
      403
    );
    check(
      'the confirmation must be exact',
      (await postJson('/api/reset', { confirm: 'reset', password: 'password123' }, outsider)).status,
      422
    );
    check(
      'and there is no way to name someone else',
      (await postJson('/api/reset', { confirm: 'RESET', password: 'password123', userId: owner.cookie }, outsider)).status,
      200
    );
    // The outsider just reset themselves; the owner's data is untouched.
    check('the other account still has its pacts', (await call('/api/pacts', { jar: owner })).status, 200);
    check('and is still signed in', (await call('/today', { jar: owner })).status, 200);
    check('while the reset account is sent back to setup', (await call('/today', { jar: outsider })).status, 307);
  }

  console.log('\nSetup is required, and private');
  {
    const fresh = await postJson('/api/auth/signup', {
      email: `setup${stamp}@t.test`,
      password: 'password123',
      name: 'Needs Setup',
    });
    const jar: Jar = { cookie: (fresh.setCookie ?? '').split(';')[0] };
    check('a brand-new account is sent to setup', (await call('/today', { jar })).status, 307);
    check('and cannot skip to the app', (await call('/log', { jar })).status, 307);

    const loaded = await call('/api/onboarding', { jar });
    check('it can read its own draft', loaded.status, 200);
    check('which says setup is needed', JSON.parse(loaded.body).needed, true);

    // A draft belongs to one account and is never readable by another.
    const otherDraft = await call('/api/onboarding', { jar: owner });
    check(
      "another account's draft is its own, not this one's",
      JSON.parse(otherDraft.body).draft?.displayName !== 'Needs Setup',
      true
    );
    check('a signed-out request gets nothing', (await call('/api/onboarding')).status, 401);

    // The floor the calculator enforces is enforced again on the way in.
    const tooLow = await postJson(
      '/api/onboarding',
      { action: 'save', draft: { step: 4, calorieGoal: 400 } },
      jar
    );
    check('an unsafe calorie goal is refused', tooLow.status, 422);
    const unknownField = await postJson(
      '/api/onboarding',
      { action: 'save', draft: { step: 1, isAdmin: true } },
      jar
    );
    check('a draft cannot smuggle in unknown fields', unknownField.status, 422);

    await postJson('/api/onboarding', { action: 'complete', draft: { step: 8, role: 'PARTICIPANT' } }, jar);
    check('once finished, the app opens', (await call('/today', { jar })).status, 200);
  }

  console.log('\nAvatars are not public');
  {
    check('a signed-out request is rejected', (await call(`/api/avatar/${stamp}/file`)).status, 401);
    check(
      'an unconnected account 404s rather than confirming the person exists',
      (await call('/api/avatar/nonexistent-id/file', { jar: outsider })).status,
      404
    );
  }

  console.log('\nViewers are kept out of owner screens');
  check('viewer hitting /today is redirected', (await call('/today', { jar: kid })).status, 307);
  check('viewer hitting /settings/family is redirected', (await call('/settings/family', { jar: kid })).status, 307);
  check('viewer is sent to the person they follow', (await call('/people', { jar: kid })).status, 307);
  check('viewer can load the community feed', (await call('/community', { jar: kid })).status, 200);
  check('viewer hitting /log is redirected', (await call('/log', { jar: kid })).status, 307);
  check('viewer hitting /progress is redirected', (await call('/progress', { jar: kid })).status, 307);
  check('viewer hitting /food is redirected', (await call('/food', { jar: kid })).status, 307);
  check('viewer hitting /reports is redirected', (await call('/reports', { jar: kid })).status, 307);

  console.log('\nFinding people, and what a search may reveal');
  {
    // The reset section above sent this account back to setup, and every app
    // page redirects there until it is finished.
    await finishSetup(outsider);
    const me = JSON.parse((await call('/api/family/whoami', { jar: owner })).body || '{}');
    const search = async (term: string, jar: Jar) =>
      JSON.parse((await call(`/api/connections?q=${encodeURIComponent(term)}`, { jar })).body || '{}');

    check(
      'a signed-out search is refused',
      (await call('/api/connections?q=owner')).status,
      401
    );
    const one = await search('o', outsider);
    check('one character finds nobody', one.people?.length, 0);

    const byName = await search('Owner', outsider);
    check('a name finds somebody', byName.people?.length >= 1, true);
    check(
      'and no email comes back with them',
      JSON.stringify(byName.people ?? []).includes('@'),
      false
    );
    check(
      'a partial email finds nobody',
      (await search('o' + stamp, outsider)).people?.length,
      0
    );
    const selfOnly = await search(`o${stamp}@t.test`, owner);
    check('and nobody finds themselves, even by their own address', selfOnly.people?.length, 0);
    void me;
  }

  console.log('\nConnecting, and the consent in the middle of it');
  {
    const ownerId = JSON.parse((await call('/api/family/whoami', { jar: owner })).body || '{}').id;
    const outsiderId = JSON.parse((await call('/api/family/whoami', { jar: outsider })).body || '{}').id;

    const asked = await postJson(
      '/api/connections',
      { action: 'request', userId: ownerId, kind: 'FOLLOW' },
      outsider
    );
    check('an outsider may ask to follow', asked.status, 200);
    check(
      'but asking grants nothing yet',
      (await call(`/people/${ownerId}`, { jar: outsider })).status,
      404
    );
    check(
      'asking twice is refused',
      (await postJson('/api/connections', { action: 'request', userId: ownerId, kind: 'FOLLOW' }, outsider))
        .status,
      422
    );
    check(
      'and nobody can ask on somebody else behalf',
      (await postJson('/api/connections', { action: 'request', userId: ownerId, kind: 'FOLLOW' })).status,
      401
    );

    const requestId = JSON.parse(asked.body || '{}').requestId as string;
    check(
      'a stranger cannot accept it',
      (await postJson('/api/connections', { action: 'accept', requestId }, kid)).status,
      404
    );
    check(
      'nor cancel somebody else request',
      (await postJson('/api/connections', { action: 'cancel', requestId }, kid)).status,
      404
    );
    check(
      'the person asked can accept',
      (await postJson('/api/connections', { action: 'accept', requestId }, owner)).status,
      200
    );
    check(
      'and now the dashboard opens',
      (await call(`/people/${ownerId}`, { jar: outsider })).status,
      200
    );
    check(
      'the other direction still does not',
      (await call(`/people/${outsiderId}`, { jar: owner })).status,
      404
    );

    // Blocking ends it from either side, and cannot be undone by the blocked.
    check(
      'blocking is allowed',
      (await postJson('/api/connections', { action: 'block', userId: outsiderId }, owner)).status,
      200
    );
    check(
      'and the dashboard closes again',
      (await call(`/people/${ownerId}`, { jar: outsider })).status,
      404
    );
    check(
      'the blocked person cannot ask again',
      (await postJson('/api/connections', { action: 'request', userId: ownerId, kind: 'FOLLOW' }, outsider))
        .status,
      404
    );
    check(
      'nor unblock themselves',
      (await postJson('/api/connections', { action: 'unblock', userId: ownerId }, outsider)).status,
      200
    );
    check(
      'which changes nothing, because the block is the other way',
      (await call(`/people/${ownerId}`, { jar: outsider })).status,
      404
    );
    await postJson('/api/connections', { action: 'unblock', userId: outsiderId }, owner);
  }

  console.log('\nA handle belongs to one account');
  {
    check(
      'a handle can be claimed',
      (await postJson('/api/connections', { action: 'set_username', username: `taken${stamp}` }, owner))
        .status,
      200
    );
    check(
      'and not claimed twice',
      (await postJson('/api/connections', { action: 'set_username', username: `taken${stamp}` }, outsider))
        .status,
      422
    );
    check(
      'nonsense is refused',
      (await postJson('/api/connections', { action: 'set_username', username: 'a b c' }, outsider)).status,
      422
    );
  }

  console.log('\nStarting to participate is a decision about your own account');
  // Last, because it changes what `kid` is allowed to do.
  {
    check(
      'a supporter may turn their own tracking on',
      (await postJson('/api/account/participate', {}, kid)).status,
      200
    );
    check(
      'and it is idempotent',
      (await postJson('/api/account/participate', {}, kid)).status,
      200
    );
    check(
      'a signed-out request cannot',
      (await postJson('/api/account/participate', {})).status,
      401
    );
  }


  console.log('\nAnd afterwards they can reach their own tracking');
  check('the former supporter can now load /today', (await call('/today', { jar: kid })).status, 200);
  check('and still supports who they supported', (await call('/people', { jar: kid })).status, 307);

  console.log(failed === 0 ? `\n${passed} HTTP authorization checks passed.\n` : `\n${failed} of ${passed + failed} FAILED.\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('\nCould not reach the server. Start it first, then set BASE_URL.\n', error);
  process.exit(1);
});
