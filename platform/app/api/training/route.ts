import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';
import { aiConfigured } from '@/lib/ai/claude';

export const dynamic = 'force-dynamic';

/** Everything the training screen shows at a glance: imports, totals per topic, answer counts. */
export async function GET() {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const [overview, jobs, channels] = await Promise.all([
    session.supabase.rpc('training_overview', { p_shop: session.shop.id }),
    session.supabase
      .from('import_jobs')
      .select('id, channel_id, status, since, total_threads, done_threads, failed_threads, messages_imported, error, retry_at, created_at, finished_at')
      .eq('shop_id', session.shop.id)
      .order('created_at', { ascending: false })
      .limit(40),
    session.supabase.from('channels').select('id, kind, name, status').eq('shop_id', session.shop.id).neq('kind', 'webchat').order('created_at'),
  ]);
  if (overview.error) return NextResponse.json({ error: overview.error.message }, { status: 500 });

  // Newest import per channel.
  const latest = new Map<string, unknown>();
  for (const job of jobs.data ?? []) if (!latest.has(job.channel_id)) latest.set(job.channel_id, job);

  return NextResponse.json({
    overview: overview.data,
    channels: (channels.data ?? []).map((c) => ({ ...c, job: latest.get(c.id) ?? null })),
    ai: { ready: aiConfigured() },
    canManage: session.shop.role !== 'agent',
    // With a scheduler set up (CRON_SECRET), imports continue while the page is closed.
    background: Boolean(process.env.CRON_SECRET),
  });
}
