/**
 * Everything the server does at boot. This lives apart from
 * instrumentation.ts because Next builds that file for the edge runtime too,
 * and these dependencies (crypto, web-push, node-cron) do not exist there.
 * next.config aliases this module away from the edge bundle.
 *
 * Boots the reminder scheduler inside the Next server so Railway stays a single
 * service. Set ENABLE_IN_PROCESS_CRON=false and drive /api/cron/tick from
 * Railway Cron instead if you ever scale to more than one instance.
 */
export async function boot() {
  // Generates the push keypair and session secret on first boot so a fresh
  // deploy needs no manual key generation.
  try {
    const { ensureRuntimeConfig } = await import('@/lib/runtime-config');
    await ensureRuntimeConfig();
  } catch (error) {
    console.error('[config] could not prepare runtime config', error);
  }

  if (process.env.ENABLE_IN_PROCESS_CRON === 'false') {
    console.log('[reminders] in-process scheduler disabled (ENABLE_IN_PROCESS_CRON=false)');
    return;
  }

  const cron = (await import('node-cron')).default;
  const { runReminderTick } = await import('@/lib/reminders');
  const { runRecapTick } = await import('@/lib/recap-notify');

  let running = false;

  cron.schedule('*/5 * * * *', async () => {
    if (running) return; // A slow tick must not stack on the next one.
    running = true;
    try {
      const result = await runReminderTick();
      if (result.sent > 0) {
        console.log(`[reminders] checked ${result.checked} users, sent ${result.sent}`);
      }
      // The recap rides the same tick rather than needing its own service.
      const recap = await runRecapTick().catch((error) => {
        console.error('[recap] tick failed', error);
        return { built: 0, notified: 0 };
      });
      if (recap.notified > 0) {
        console.log(`[recap] announced ${recap.notified} weekly recaps`);
      }
    } catch (error) {
      console.error('[reminders] tick failed', error);
    } finally {
      running = false;
    }
  });

  console.log('[reminders] in-process scheduler started (every 5 minutes)');
}
