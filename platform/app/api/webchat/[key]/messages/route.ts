import { NextResponse, type NextRequest } from 'next/server';
import { adminClient } from '@/lib/supabase/admin';
import { findWidgetChannel, visitorId } from '@/lib/webchat/visitor';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ key: string }> };

async function conversationOf(key: string, request: Request) {
  const admin = adminClient();
  const channel = await findWidgetChannel(admin, key);
  const visitor = visitorId(request.headers.get('x-visitor-token'));
  if (!channel || !visitor) return { admin, channel, visitor, conversationId: null as string | null };
  const { data } = await admin
    .from('conversations')
    .select('id')
    .eq('channel_id', channel.id)
    .eq('kind', 'message')
    .eq('thread_key', visitor)
    .maybeSingle();
  return { admin, channel, visitor, conversationId: (data?.id as string | undefined) ?? null };
}

/** The visitor's own messages and the shop's replies. The chat window asks every few seconds. */
export async function GET(request: NextRequest, { params }: Context) {
  const { key } = await params;
  const { admin, channel, visitor, conversationId } = await conversationOf(key, request);
  if (!channel || !visitor) return NextResponse.json({ error: 'This chat is not available.' }, { status: 404 });
  if (!conversationId) return NextResponse.json({ messages: [] });

  let query = admin
    .from('messages')
    .select('id, direction, body, created_at')
    .eq('conversation_id', conversationId)
    .eq('status', 'sent')
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(200);
  const after = request.nextUrl.searchParams.get('after');
  if (after && !Number.isNaN(Date.parse(after))) query = query.gt('created_at', after);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Try again in a moment.' }, { status: 500 });
  return NextResponse.json({ messages: data });
}

/** A new message from a website visitor. Lands in the same inbox as Messenger and Instagram. */
export async function POST(request: NextRequest, { params }: Context) {
  const { key } = await params;
  const { admin, channel, visitor, conversationId } = await conversationOf(key, request);
  if (!channel || !visitor) return NextResponse.json({ error: 'This chat is not available.' }, { status: 404 });

  const input = (await request.json().catch(() => ({}))) as { text?: unknown; name?: unknown };
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text || text.length > 2000) {
    return NextResponse.json({ error: 'Write a message of up to 2,000 characters.' }, { status: 400 });
  }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 60) : '';

  // Simple flood guard: at most 12 messages a minute from one visitor.
  if (conversationId) {
    const { count } = await admin
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('conversation_id', conversationId)
      .eq('direction', 'in')
      .gt('created_at', new Date(Date.now() - 60_000).toISOString());
    if ((count ?? 0) >= 12) {
      return NextResponse.json({ error: 'You are sending messages very quickly. Wait a moment.' }, { status: 429 });
    }
  }

  const { data, error } = await admin.rpc('ingest_message', {
    p: {
      channel_kind: 'webchat',
      channel_external_id: channel.external_id,
      kind: 'message',
      thread_key: visitor,
      title: 'Website chat',
      contact: { external_id: visitor, name: name || null },
      message: { direction: 'in', sender: 'customer', body: text, attachments: [] },
    },
  });
  if (error || !data?.ok) return NextResponse.json({ error: 'Your message was not sent. Try again.' }, { status: 500 });

  const { data: message } = await admin
    .from('messages')
    .select('id, direction, body, created_at')
    .eq('id', data.message_id)
    .maybeSingle();
  return NextResponse.json({ message });
}
