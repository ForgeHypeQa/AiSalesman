import type { Attachment } from '@/lib/types';

/**
 * Turns Meta webhook payloads into one small, uniform shape the inbox can file.
 *
 * Four kinds of activity arrive on two webhook "objects":
 *   object "page"      → entry.messaging = Messenger messages, entry.changes(field feed) = Facebook comments
 *   object "instagram" → entry.messaging = Instagram messages, entry.changes(field comments) = Instagram comments
 */

export interface IngestEvent {
  type: 'ingest';
  channel_kind: 'messenger' | 'instagram';
  channel_external_id: string;
  kind: 'message' | 'comment';
  /** Missing for a reply the page wrote itself; parent_external_id then finds the thread. */
  thread_key?: string;
  parent_external_id?: string;
  title?: string;
  post_url?: string;
  contact?: { external_id: string; name?: string; username?: string };
  message: {
    external_id: string;
    direction: 'in' | 'out';
    sender: 'customer' | 'staff';
    body: string | null;
    attachments: Attachment[];
    reply_mode?: 'public';
    created_at: string;
  };
}

export interface AmendEvent {
  type: 'amend';
  channel_kind: 'messenger' | 'instagram';
  channel_external_id: string;
  external_id: string;
  body?: string;
  deleted: boolean;
}

export type InboxEvent = IngestEvent | AmendEvent;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Meta sends some timestamps in seconds and some in milliseconds. */
function toIso(time: unknown): string {
  const n = Number(time);
  if (!Number.isFinite(n) || n <= 0) return new Date().toISOString();
  return new Date(n < 1e12 ? n * 1000 : n).toISOString();
}

function attachmentsOf(message: Json): Attachment[] {
  const list: Json[] = Array.isArray(message.attachments) ? message.attachments : [];
  return list.map((a) => ({ type: String(a.type ?? 'file'), url: a.payload?.url ?? undefined }));
}

function fromMessaging(kind: 'messenger' | 'instagram', accountId: string, item: Json): InboxEvent[] {
  const senderId = String(item.sender?.id ?? '');
  const recipientId = String(item.recipient?.id ?? '');

  if (item.message) {
    const m: Json = item.message;
    if (!m.mid) return [];
    if (m.is_deleted) {
      return [{ type: 'amend', channel_kind: kind, channel_external_id: accountId, external_id: m.mid, deleted: true }];
    }
    // An "echo" is a message the shop itself sent (from this app, Meta Business Suite or the phone app).
    const echo = Boolean(m.is_echo) || senderId === accountId;
    const customerId = echo ? recipientId : senderId;
    if (!customerId) return [];
    const attachments = attachmentsOf(m);
    let body: string | null = typeof m.text === 'string' ? m.text : null;
    if (!body && m.is_unsupported) body = '[This message type cannot be shown here]';
    if (!body && attachments.length === 0) return [];
    return [
      {
        type: 'ingest',
        channel_kind: kind,
        channel_external_id: accountId,
        kind: 'message',
        thread_key: customerId,
        contact: { external_id: customerId },
        message: {
          external_id: m.mid,
          direction: echo ? 'out' : 'in',
          sender: echo ? 'staff' : 'customer',
          body,
          attachments,
          created_at: toIso(item.timestamp),
        },
      },
    ];
  }

  // A tap on a button (for example "Get started"). Shown as the button's label.
  if (item.postback && senderId) {
    return [
      {
        type: 'ingest',
        channel_kind: kind,
        channel_external_id: accountId,
        kind: 'message',
        thread_key: senderId,
        contact: { external_id: senderId },
        message: {
          external_id: item.postback.mid ?? `postback_${senderId}_${item.timestamp}`,
          direction: 'in',
          sender: 'customer',
          body: item.postback.title ?? item.postback.payload ?? '[button tap]',
          attachments: [],
          created_at: toIso(item.timestamp),
        },
      },
    ];
  }

  // Deliveries, read receipts and reactions are not shown in the inbox.
  return [];
}

function fromPageFeed(pageId: string, value: Json, entryTime: unknown): InboxEvent[] {
  if (value.item !== 'comment' || !value.comment_id) return [];
  const base = { channel_kind: 'messenger' as const, channel_external_id: pageId };

  if (value.verb === 'remove') {
    return [{ type: 'amend', ...base, external_id: value.comment_id, deleted: true }];
  }
  if (value.verb === 'edited') {
    return [{ type: 'amend', ...base, external_id: value.comment_id, body: value.message ?? '', deleted: false }];
  }
  if (value.verb !== 'add') return [];

  const authorId = String(value.from?.id ?? '');
  if (!authorId) return [];
  const attachments: Attachment[] = value.photo ? [{ type: 'image', url: value.photo }] : [];
  const message = {
    external_id: String(value.comment_id),
    body: typeof value.message === 'string' && value.message ? value.message : null,
    attachments,
    created_at: toIso(value.created_time ?? entryTime),
  };

  if (authorId === pageId) {
    // The page replied (from this app or from Meta's own tools).
    if (!value.parent_id || value.parent_id === value.post_id) return [];
    return [
      {
        type: 'ingest',
        ...base,
        kind: 'comment',
        parent_external_id: String(value.parent_id),
        message: { ...message, direction: 'out', sender: 'staff', reply_mode: 'public' },
      },
    ];
  }

  return [
    {
      type: 'ingest',
      ...base,
      kind: 'comment',
      thread_key: `${value.post_id}:${authorId}`,
      title: 'Comment on a Facebook post',
      post_url: value.post?.permalink_url ?? undefined,
      contact: { external_id: authorId, name: value.from?.name ?? undefined },
      message: { ...message, direction: 'in', sender: 'customer' },
    },
  ];
}

function fromInstagramComment(accountId: string, value: Json, entryTime: unknown, live: boolean): InboxEvent[] {
  if (!value.id) return [];
  const base = { channel_kind: 'instagram' as const, channel_external_id: accountId };
  const authorId = String(value.from?.id ?? '');
  if (!authorId) return [];
  const message = {
    external_id: String(value.id),
    body: typeof value.text === 'string' && value.text ? value.text : null,
    attachments: [] as Attachment[],
    created_at: toIso(entryTime),
  };

  if (authorId === accountId) {
    if (!value.parent_id) return [];
    return [
      {
        type: 'ingest',
        ...base,
        kind: 'comment',
        parent_external_id: String(value.parent_id),
        message: { ...message, direction: 'out', sender: 'staff', reply_mode: 'public' },
      },
    ];
  }

  const mediaId = String(value.media?.id ?? 'unknown');
  return [
    {
      type: 'ingest',
      ...base,
      kind: 'comment',
      thread_key: `${mediaId}:${authorId}`,
      title: live ? 'Comment on an Instagram Live' : 'Comment on an Instagram post',
      contact: { external_id: authorId, username: value.from?.username ?? undefined },
      message: { ...message, direction: 'in', sender: 'customer' },
    },
  ];
}

/** Entry point: one webhook delivery in, zero or more inbox events out. Unknown shapes are skipped. */
export function normalize(payload: unknown): InboxEvent[] {
  const p = payload as Json;
  if (!p || typeof p !== 'object' || !Array.isArray(p.entry)) return [];
  const events: InboxEvent[] = [];

  for (const entry of p.entry as Json[]) {
    const accountId = String(entry?.id ?? '');
    if (!accountId) continue;
    const kind = p.object === 'page' ? 'messenger' : p.object === 'instagram' ? 'instagram' : null;
    if (!kind) continue;

    // "standby" carries the same messages when another app is the primary receiver for the page.
    const messaging: Json[] = [...(entry.messaging ?? []), ...(entry.standby ?? [])];
    for (const item of messaging) events.push(...fromMessaging(kind, accountId, item));

    for (const change of (entry.changes ?? []) as Json[]) {
      const value: Json = change?.value ?? {};
      if (kind === 'messenger' && change.field === 'feed') {
        events.push(...fromPageFeed(accountId, value, entry.time));
      } else if (kind === 'instagram' && (change.field === 'comments' || change.field === 'live_comments')) {
        events.push(...fromInstagramComment(accountId, value, entry.time, change.field === 'live_comments'));
      }
    }
  }
  return events;
}
