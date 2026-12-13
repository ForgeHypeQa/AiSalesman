import { NextResponse, type NextRequest } from 'next/server';
import { apiSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const FILTERS = ['all', 'messenger', 'instagram', 'comments', 'webchat'] as const;

/** The conversation list. Row-level security limits it to the signed-in user's shop. */
export async function GET(request: NextRequest) {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const filter = FILTERS.find((f) => f === params.get('filter')) ?? 'all';
  const status = params.get('status') === 'closed' ? 'closed' : 'open';

  // Channels first: the list is filtered by channel id, and the screen needs them for the connection banner.
  const channels = await session.supabase
    .from('channels')
    .select('id, kind, name, status, status_detail')
    .eq('shop_id', session.shop.id);
  const kindOf = new Map((channels.data ?? []).map((c) => [c.id as string, c.kind as string]));

  let query = session.supabase
    .from('conversations')
    .select('*, contact:contacts(id, external_id, name, username, avatar_url), channel:channels(id, kind, name, status)')
    .eq('shop_id', session.shop.id)
    .eq('status', status)
    .not('last_message_at', 'is', null)
    .order('last_message_at', { ascending: false })
    .limit(100);

  if (filter === 'comments') {
    query = query.eq('kind', 'comment');
  } else if (filter !== 'all') {
    const ids = [...kindOf].filter(([, kind]) => kind === filter).map(([id]) => id);
    if (ids.length === 0) {
      return NextResponse.json({ conversations: [], counts: await unreadCounts(), channels: channels.data ?? [] });
    }
    query = query.eq('kind', 'message').in('channel_id', ids);
  }

  // Unread totals per tab, for the little counters.
  async function unreadCounts() {
    const counts: Record<string, number> = { all: 0, messenger: 0, instagram: 0, comments: 0, webchat: 0 };
    const { data } = await session!.supabase
      .from('conversations')
      .select('kind, channel_id')
      .eq('shop_id', session!.shop.id)
      .eq('status', 'open')
      .gt('unread_count', 0);
    for (const row of data ?? []) {
      counts.all++;
      const kind = kindOf.get(row.channel_id as string);
      if (row.kind === 'comment') counts.comments++;
      else if (kind && kind in counts) counts[kind]++;
    }
    return counts;
  }

  const [list, counts] = await Promise.all([query, unreadCounts()]);
  if (list.error) return NextResponse.json({ error: list.error.message }, { status: 500 });

  return NextResponse.json({ conversations: list.data, counts, channels: channels.data ?? [] });
}
