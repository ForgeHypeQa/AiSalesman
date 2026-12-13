import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';
import { deliverReply, ReplyError, type ReplyMode } from '@/lib/inbox/reply';
import { adminClient } from '@/lib/supabase/admin';
import type { Channel, Contact, Conversation } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

/** Sends a staff reply on whichever platform the thread lives on, then records it. */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const input = (await request.json().catch(() => ({}))) as { text?: unknown; mode?: unknown };
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) return NextResponse.json({ error: 'Write a reply first.' }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: 'Keep a reply under 2,000 characters.' }, { status: 400 });
  const mode: ReplyMode = input.mode === 'private' ? 'private' : 'public';

  // Read through the user's own client first: row-level security proves they may see this thread.
  const { data: row } = await session.supabase
    .from('conversations')
    .select('*, contact:contacts(id, external_id, name, username, avatar_url), channel:channels(*)')
    .eq('id', id)
    .maybeSingle();
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const conversation = row as Conversation & { contact: Contact; channel: Channel };

  const admin = adminClient();
  const [{ data: secret }, { data: lastComment }] = await Promise.all([
    admin.from('channel_secrets').select('access_token').eq('channel_id', conversation.channel_id).maybeSingle(),
    conversation.kind === 'comment'
      ? admin
          .from('messages')
          .select('external_id')
          .eq('conversation_id', id)
          .eq('direction', 'in')
          .is('deleted_at', null)
          .not('external_id', 'is', null)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const record = (externalId: string | null, replyMode: string | null, status: 'sent' | 'failed', error: string | null) =>
    admin.rpc('record_reply', {
      p_conversation: id,
      p_user: session.user.id,
      p_body: text,
      p_external_id: externalId,
      p_reply_mode: replyMode,
      p_status: status,
      p_error: error,
    });

  try {
    const sent = await deliverReply({
      conversation,
      channel: conversation.channel,
      token: secret?.access_token ?? null,
      text,
      mode,
      contactExternalId: conversation.contact.external_id,
      lastCommentId: lastComment?.external_id ?? null,
    });
    const { data: messageId, error } = await record(sent.externalId, sent.replyMode, 'sent', null);
    if (error) {
      // The customer has the reply; only our copy failed to save.
      return NextResponse.json({ ok: true, warning: 'Sent, but it may take a moment to appear here.' });
    }
    return NextResponse.json({ ok: true, message_id: messageId });
  } catch (error) {
    const message = error instanceof ReplyError ? error.message : 'The reply could not be sent.';
    await record(null, conversation.kind === 'comment' ? mode : null, 'failed', message);
    if (error instanceof ReplyError && error.needsReconnect) {
      await admin.from('channels').update({ status: 'needs_reconnect', status_detail: message }).eq('id', conversation.channel_id);
    }
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
