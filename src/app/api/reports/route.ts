import { z } from 'zod';
import { getContext } from '@/lib/context';
import { fail } from '@/lib/api';
import { ForbiddenError, NotFoundError } from '@/lib/authz';
import {
  buildChallengeReport,
  buildWeeklyReport,
  reportFilename,
  reportToCsv,
  reportToMarkdown,
} from '@/lib/reports';

const query = z.object({
  kind: z.enum(['week', 'challenge']).default('week'),
  offset: z.coerce.number().int().min(0).max(104).default(0),
  challengeId: z.string().optional(),
  format: z.enum(['md', 'csv']).default('md'),
});

/** Downloads the caller's own report. There is no way to request someone else's. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = query.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);
  const input = parsed.data;

  try {
    const ctx = await getContext();
    const report =
      input.kind === 'challenge'
        ? await buildChallengeReport(ctx, input.challengeId)
        : await buildWeeklyReport(ctx, input.offset);
    if (!report) return fail('No challenge to report on yet', 404);

    const body = input.format === 'csv' ? reportToCsv(report) : reportToMarkdown(report, ctx.user.name);
    return new Response(body, {
      headers: {
        'content-type':
          input.format === 'csv' ? 'text/csv; charset=utf-8' : 'text/markdown; charset=utf-8',
        'content-disposition': `attachment; filename="${reportFilename(report, input.format)}"`,
        'cache-control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError) return fail('Not found', 404);
    if (error instanceof ForbiddenError) return fail(error.message, 403);
    throw error;
  }
}
