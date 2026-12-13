import { call } from '@/lib/meta/graph';
import type { Attachment } from '@/lib/types';

/**
 * Reading a page's past chats through Meta's Conversations API.
 *
 * Two limits set by Meta shape this file:
 *   - The list of chats cannot be filtered by date, so we page through it newest-first
 *     and stop once a whole page is older than the period we want.
 *   - Meta only shares the details of the 20 most recent messages of a chat. Asking for
 *     older ones returns an error, which we treat as "that is all there is".
 */

export interface ThreadRef {
  external_id: string;
  customer_external_id: string | null;
  customer_name: string | null;
  customer_username: string | null;
  updated_time: string | null;
}

export interface HistoryMessage {
  external_id: string;
  direction: 'in' | 'out';
  body: string | null;
  attachments: Attachment[];
  created_at: string;
}

/** Who "we" are in a chat: the Page (Messenger) or the Instagram account, by id and by username. */
export interface Account {
  platform: 'messenger' | 'instagram';
  /** Page id used in the request path. For Instagram this is the linked Facebook Page. */
  pageId: string;
  /** Page id (Messenger) or Instagram account id (Instagram): the sender id of our own messages. */
  selfId: string;
  selfUsername?: string | null;
}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const isSelf = (account: Account, who: Json | undefined) =>
  Boolean(who) &&
  (String(who!.id ?? '') === account.selfId ||
    String(who!.id ?? '') === account.pageId ||
    (Boolean(account.selfUsername) && who!.username === account.selfUsername));

const iso = (value: unknown): string | null => {
  const time = Date.parse(String(value ?? ''));
  return Number.isNaN(time) ? null : new Date(time).toISOString();
};

/** One page of the chat list, newest first. `next` is the cursor for the following page. */
export async function listThreads(account: Account, token: string, after?: string | null) {
  const query: Record<string, string> = {
    platform: account.platform,
    fields: 'id,updated_time,participants',
    limit: '50',
  };
  if (after) query.after = after;
  const r = await call<{ data?: Json[]; paging?: { cursors?: { after?: string }; next?: string } }>(
    `/${account.pageId}/conversations`,
    { token, query },
  );
  const threads: ThreadRef[] = (r.data ?? []).map((row) => {
    const people: Json[] = row.participants?.data ?? [];
    const customer = people.find((p) => !isSelf(account, p));
    return {
      external_id: String(row.id),
      customer_external_id: customer?.id ? String(customer.id) : null,
      customer_name: customer?.name ?? null,
      customer_username: customer?.username ?? null,
      updated_time: iso(row.updated_time),
    };
  });
  return { threads, next: r.paging?.next ? (r.paging.cursors?.after ?? null) : null };
}

/**
 * The messages Meta will share for one chat, oldest first, limited to `since` and later.
 * Stops quietly at Meta's 20-message limit instead of failing the whole chat.
 */
export async function readThread(account: Account, token: string, threadId: string, since: string, maxPages = 3) {
  const sinceTime = Date.parse(since);
  const messages: HistoryMessage[] = [];
  let after: string | null = null;

  for (let page = 0; page < maxPages; page++) {
    const query: Record<string, string> = {
      fields: 'id,created_time,from,message,attachments{mime_type,name,image_data,video_data,file_url}',
      limit: '20',
    };
    if (after) query.after = after;

    let r: { data?: Json[]; paging?: { cursors?: { after?: string }; next?: string } };
    try {
      r = await call(`/${threadId}/messages`, { token, query });
    } catch (error) {
      // The first page must work. Later pages fail once we pass the messages Meta is willing to share.
      if (page === 0) throw error;
      break;
    }

    let reachedOlder = false;
    for (const m of r.data ?? []) {
      const created = iso(m.created_time);
      if (!m.id || !created) continue;
      if (Date.parse(created) < sinceTime) {
        reachedOlder = true;
        continue;
      }
      const attachments: Attachment[] = ((m.attachments?.data ?? []) as Json[]).map((a) => {
        const url = a.image_data?.url ?? a.video_data?.url ?? a.file_url ?? undefined;
        const type = a.image_data ? 'image' : a.video_data ? 'video' : String(a.mime_type ?? 'file').split('/')[0];
        return { type, url };
      });
      const body = typeof m.message === 'string' && m.message.trim() ? m.message : null;
      if (!body && attachments.length === 0) continue;
      messages.push({
        external_id: String(m.id),
        direction: isSelf(account, m.from) ? 'out' : 'in',
        body,
        attachments,
        created_at: created,
      });
    }

    after = r.paging?.next ? (r.paging.cursors?.after ?? null) : null;
    if (!after || reachedOlder) break;
  }

  return messages.sort((a, b) => a.created_at.localeCompare(b.created_at));
}
