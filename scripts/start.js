#!/usr/bin/env node
/**
 * Railway start command: bring the database schema up to date, then serve.
 */
const { execSync, spawn } = require('child_process');

const MAX_ATTEMPTS = 5;
const BASELINE = '0_baseline';

function fail(lines) {
  console.error('\n' + '='.repeat(64));
  for (const line of lines) console.error(line);
  console.error('='.repeat(64) + '\n');
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  fail([
    'FAST FORWARD cannot start: DATABASE_URL is not set.',
    '',
    'On Railway:',
    '  1. Add a PostgreSQL database to this project',
    '  2. On THIS service, open Variables and add:',
    '',
    '       DATABASE_URL = ${{Postgres.DATABASE_URL}}',
    '',
    '     Type it exactly, including the ${{ }} — Railway reference syntax.',
    '  3. Redeploy.',
  ]);
}

function run(command) {
  execSync(command, { stdio: 'inherit' });
}

/**
 * Production was first created with `prisma db push`, so it has no migration
 * history. Running `migrate deploy` against it would try to re-create tables
 * that already exist. When we detect that shape — tables present, history
 * absent — the baseline is marked as already applied so only genuinely new
 * migrations run. A fresh database skips this and applies everything in order.
 */
function baselineIfNeeded() {
  let status = '';
  try {
    status = execSync('npx prisma migrate status 2>&1', { encoding: 'utf8' });
  } catch (error) {
    // Pending migrations make this exit non-zero; the output is what matters.
    status = (error.stdout || '') + (error.stderr || '');
  }

  const alreadyBaselined = status.includes(BASELINE) && !status.includes(`${BASELINE}\n`)
    ? false
    : /Database schema is up to date/i.test(status);
  if (alreadyBaselined) return;

  // Does the database already carry application tables?
  let populated = false;
  try {
    const probe = execSync(
      `npx prisma db execute --stdin --schema prisma/schema.prisma`,
      { input: 'SELECT 1 FROM "User" LIMIT 1;', encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    void probe;
    populated = true;
  } catch {
    populated = false;
  }

  let hasHistory = false;
  try {
    execSync(`npx prisma db execute --stdin --schema prisma/schema.prisma`, {
      input: 'SELECT 1 FROM "_prisma_migrations" LIMIT 1;',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    hasHistory = true;
  } catch {
    hasHistory = false;
  }

  if (populated && !hasHistory) {
    console.log('[start] existing database detected without migration history — baselining');
    run(`npx prisma migrate resolve --applied ${BASELINE}`);
  }
}

let migrated = false;
for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
  try {
    console.log(`[start] applying migrations (attempt ${attempt}/${MAX_ATTEMPTS})...`);
    baselineIfNeeded();
    run('npx prisma migrate deploy');
    migrated = true;
    break;
  } catch {
    if (attempt === MAX_ATTEMPTS) break;
    const waitSeconds = attempt * 3;
    console.log(`[start] database not ready yet — retrying in ${waitSeconds}s`);
    execSync(`sleep ${waitSeconds}`);
  }
}

if (!migrated) {
  fail([
    'FAST FORWARD could not apply database migrations.',
    '',
    'No schema changes were made. Check that:',
    '  - The PostgreSQL service in this project is running',
    '  - DATABASE_URL points at it, ideally as ${{Postgres.DATABASE_URL}}',
    '',
    'The Prisma error above has the specific reason.',
  ]);
}

console.log('[start] schema is up to date — starting server');

const port = process.env.PORT || '3000';
const child = spawn('npx', ['next', 'start', '-p', port], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
