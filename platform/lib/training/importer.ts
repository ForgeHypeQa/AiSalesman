import { GraphError } from '@/lib/meta/graph';
import { listThreads, readThread, type Account, type HistoryMessage, type ThreadRef } from '@/lib/meta/history';
import { classifyTopic } from '@/lib/training/topics';
import type { Channel } from '@/lib/types';

/**
 * The background import of a channel's past chats.
 *
 * Hosting gives each request only a few seconds, so the import is cut into small slices.
 * Every slice claims the job, does a little work, saves where it got to, and lets go.
 * Anything can call for the next slice: the training screen while it is open, or a timer.
 *
 *   queued → scanning   list the chats, newest first, until they are older than the period
 *          → reading    fetch each chat's messages and file them (pairs are built in the database)
 *          → organizing sort the questions that were found into topics
 *          → done
 */

export interface ImportJob {
  id: string;
  shop_id: string;
  channel_id: string;
  status: 'queued' | 'scanning' | 'reading' | 'organizing' | 'done' | 'failed' | 'cancelled';
  since: string;
  scan_cursor: string | null;
  scan_pages: number;
  total_threads: number;
  done_threads: number;
  failed_threads: number;
  messages_imported: number;
  error: string | null;
  retry_at: string | null;
  created_at: string;
  finished_at: string | null;
}

/** Everything the import needs from the database. The real one is in store.ts; tests use a fake. */
export interface ImportStore {
  claimJob(shopId: string | null, seconds: number): Promise<ImportJob | null>;
  channel(channelId: string): Promise<{ channel: Channel; token: string | null } | null>;
  saveJob(id: string, patch: Partial<ImportJob> & { locked_until?: string | null }): Promise<void>;
  /** Still wanted? False once someone pressed Stop. */
  isActive(id: string): Promise<boolean>;
  addThreads(jobId: string, threads: ThreadRef[]): Promise<void>;
  countThreads(jobId: string): Promise<number>;
  pendingThreads(jobId: string, limit: number): Promise<ThreadRef[]>;
  finishThread(jobId: string, externalId: string, error: string | null): Promise<void>;
  ingestHistory(payload: {
    channel_id: string;
    thread_key: string;
    contact: { external_id: string; name: string | null; username: string | null };
    messages: HistoryMessage[];
  }): Promise<number>;
  unsortedPairs(shopId: string, limit: number): Promise<{ id: string; question: string }[]>;
  setTopics(shopId: string, rows: { id: string; topic: string }[]): Promise<void>;
  markChannelBroken(channelId: string, detail: string): Promise<void>;
}

export interface SliceOptions {
  /** Stop starting new work after this many milliseconds. */
  budgetMs?: number;
  now?: () => number;
  /** Safety cap on how many pages of the chat list one import reads (50 chats a page). */
  maxScanPages?: number;
}

const MINUTE = 60_000;

export function accountOf(channel: Channel): Account | null {
  if (channel.kind === 'messenger') {
    return { platform: 'messenger', pageId: channel.external_id, selfId: channel.external_id };
  }
  if (channel.kind === 'instagram' && channel.meta?.page_id) {
    return {
      platform: 'instagram',
      pageId: String(channel.meta.page_id),
      selfId: channel.external_id,
      selfUsername: (channel.meta.username as string | undefined) ?? null,
    };
  }
  return null;
}

/** Does one slice of work on one import. Returns the job it worked on, or null when nothing was waiting. */
export async function runImportSlice(store: ImportStore, shopId: string | null, options: SliceOptions = {}): Promise<ImportJob | null> {
  const now = options.now ?? Date.now;
  const started = now();
  const budget = options.budgetMs ?? 7000;
  const maxPages = options.maxScanPages ?? 200;
  const timeLeft = () => now() - started < budget;

  const job = await store.claimJob(shopId, 45);
  if (!job) return null;

  const finish = async (patch: Partial<ImportJob>) => {
    Object.assign(job, patch);
    await store.saveJob(job.id, { ...patch, locked_until: null });
    return job;
  };
  const fail = (error: string) => finish({ status: 'failed', error, finished_at: new Date(now()).toISOString() });

  const found = await store.channel(job.channel_id);
  const account = found ? accountOf(found.channel) : null;
  if (!found || !account) return fail('This channel is no longer connected.');
  if (!found.token) return fail('This channel has no access. Reconnect it on the Channels page.');
  const token = found.token;

  try {
    while (timeLeft()) {
      if (!(await store.isActive(job.id))) return job; // stopped by the user

      if (job.status === 'queued') {
        job.status = 'scanning';
        await store.saveJob(job.id, { status: 'scanning', error: null, retry_at: null });
        continue;
      }

      if (job.status === 'scanning') {
        const page = await listThreads(account, token, job.scan_cursor);
        const since = Date.parse(job.since);
        const wanted = page.threads.filter(
          (t) => t.customer_external_id && (!t.updated_time || Date.parse(t.updated_time) >= since),
        );
        if (wanted.length) await store.addThreads(job.id, wanted);
        job.scan_pages += 1;
        job.scan_cursor = page.next;
        job.total_threads = await store.countThreads(job.id);
        // The list is newest first: a page with nothing recent means everything after it is older still.
        const listEnded = !page.next || (page.threads.length > 0 && wanted.length === 0) || job.scan_pages >= maxPages;
        if (listEnded) job.status = 'reading';
        await store.saveJob(job.id, {
          status: job.status,
          scan_cursor: job.scan_cursor,
          scan_pages: job.scan_pages,
          total_threads: job.total_threads,
        });
        continue;
      }

      if (job.status === 'reading') {
        const threads = await store.pendingThreads(job.id, 3);
        if (threads.length === 0) {
          job.status = 'organizing';
          await store.saveJob(job.id, { status: 'organizing' });
          continue;
        }
        for (const thread of threads) {
          try {
            const messages = await readThread(account, token, thread.external_id, job.since);
            if (messages.length > 0) {
              job.messages_imported += await store.ingestHistory({
                channel_id: job.channel_id,
                thread_key: thread.customer_external_id!,
                contact: { external_id: thread.customer_external_id!, name: thread.customer_name, username: thread.customer_username },
                messages,
              });
            }
            await store.finishThread(job.id, thread.external_id, null);
            job.done_threads += 1;
          } catch (error) {
            // Problems with the connection or Meta's limits stop the import; a single unreadable chat does not.
            if (error instanceof GraphError && (error.rateLimited || error.needsReconnect)) throw error;
            await store.finishThread(job.id, thread.external_id, error instanceof Error ? error.message.slice(0, 300) : 'Unreadable');
            job.failed_threads += 1;
          }
          await store.saveJob(job.id, {
            done_threads: job.done_threads,
            failed_threads: job.failed_threads,
            messages_imported: job.messages_imported,
          });
          if (!timeLeft()) break;
        }
        continue;
      }

      if (job.status === 'organizing') {
        const pairs = await store.unsortedPairs(job.shop_id, 300);
        if (pairs.length === 0) {
          return finish({ status: 'done', finished_at: new Date(now()).toISOString() });
        }
        await store.setTopics(job.shop_id, pairs.map((p) => ({ id: p.id, topic: classifyTopic(p.question) })));
        continue;
      }

      return job; // done, failed or cancelled: nothing to do
    }
    await store.saveJob(job.id, { locked_until: null });
    return job;
  } catch (error) {
    if (error instanceof GraphError && error.rateLimited) {
      // Meta asked us to slow down: keep everything and continue in a few minutes.
      return finish({ retry_at: new Date(now() + 5 * MINUTE).toISOString(), error: 'Meta asked us to slow down. The import continues by itself.' });
    }
    if (error instanceof GraphError && error.needsReconnect) {
      await store.markChannelBroken(job.channel_id, 'Facebook no longer accepts this connection.');
      return fail('Facebook no longer accepts this connection. Reconnect the page on the Channels page, then import again.');
    }
    if (error instanceof GraphError) {
      return fail(`Meta did not allow reading past chats: ${error.message}`);
    }
    // Unknown trouble (network, database): release the job so the next slice can try again.
    await store.saveJob(job.id, { locked_until: null }).catch(() => {});
    throw error;
  }
}
