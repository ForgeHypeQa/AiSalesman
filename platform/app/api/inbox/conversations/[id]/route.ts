import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

/** One thread with its messages. Opening it also clears the unread counter. */
export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: conversation } = await session.supabase
    .from('conversations')
    .select('*, contact:contacts(id, external_id, name, username, avatar_url), channel:channels(id, kind, name, status)')
    .eq('id', id)
    .maybeSingle();
  if (!conversation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: messages, error } = await session.supabase
    .from('messages')
    .select('id, conversation_id, direction, sender, sent_by, body, attachments, external_id, reply_mode, status, error, deleted_at, created_at')
    .eq('conversation_id', id)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (conversation.unread_count > 0) {
    await session.supabase.from('conversations').update({ unread_count: 0 }).eq('id', id);
    conversation.unread_count = 0;
  }
  return NextResponse.json({ conversation, messages: (messages ?? []).reverse() });
}

/** Close or reopen a thread. */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as { status?: string };
  if (body.status !== 'open' && body.status !== 'closed') {
    return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  }
  const { data, error } = await session.supabase
    .from('conversations')
    .update({ status: body.status })
    .eq('id', id)
    .select('id, status')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ conversation: data });
}
