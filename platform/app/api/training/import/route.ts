import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';
import { adminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const MONTHS = [3, 6, 12];

/** Starts reading a channel's past chats. The reading itself happens in slices (see ./tick). */
export async function POST(request: Request) {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (session.shop.role === 'agent') {
    return NextResponse.json({ error: 'Only the shop owner or a manager can import past chats.' }, { status: 403 });
  }

  const input = (await request.json().catch(() => ({}))) as { channel_id?: unknown; months?: unknown };
  const channelId = typeof input.channel_id === 'string' && /^[0-9a-f-]{36}$/i.test(input.channel_id) ? input.channel_id : null;
  const months = MONTHS.includes(Number(input.months)) ? Number(input.months) : 12;
  if (!channelId) return NextResponse.json({ error: 'Choose a channel.' }, { status: 400 });

  const since = new Date();
  since.setMonth(since.getMonth() - months);
  const { data, error } = await adminClient().rpc('start_import', {
    p_shop: session.shop.id,
    p_channel: channelId,
    p_since: since.toISOString(),
    p_user: session.user.id,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data.ok) return NextResponse.json({ error: 'This channel has no past chats to import.' }, { status: 400 });
  return NextResponse.json({ job_id: data.job_id, already_running: data.already_running });
}
