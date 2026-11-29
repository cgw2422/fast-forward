/**
 * Next builds this file for every runtime, so it must stay free of Node-only
 * imports. The actual work lives in instrumentation-node.ts.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { boot } = await import('./instrumentation-node');
  await boot();
}
