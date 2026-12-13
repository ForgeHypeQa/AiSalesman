import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ImportJob, ImportStore } from '@/lib/training/importer';
import type { Channel } from '@/lib/types';

const ACTIVE = ['queued', 'scanning', 'reading', 'organizing'];

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

/** The import's database access, through the server-only client. */
export function supabaseImportStore(admin: SupabaseClient): ImportStore {
  return {
    async claimJob(shopId, seconds) {
      const rows = check(await admin.rpc('claim_import_job', { p_shop: shopId, p_seconds: seconds }), 'claim import') as ImportJob[] | null;
      return rows?.[0] ?? null;
    },
    async channel(channelId) {
      const { data: channel } = await admin.from('channels').select('*').eq('id', channelId).maybeSingle();
      if (!channel) return null;
      const { data: secret } = await admin.from('channel_secrets').select('access_token').eq('channel_id', channelId).maybeSingle();
      return { channel: channel as Channel, token: (secret?.access_token as string | undefined) ?? null };
    },
    async saveJob(id, patch) {
      check(await admin.from('import_jobs').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id), 'save import');
    },
    async isActive(id) {
      const { data } = await admin.from('import_jobs').select('status').eq('id', id).maybeSingle();
      return Boolean(data && ACTIVE.includes(data.status));
    },
    async addThreads(jobId, threads) {
      check(
        await admin
          .from('import_threads')
          .upsert(threads.map((t) => ({ job_id: jobId, ...t })), { onConflict: 'job_id,external_id', ignoreDuplicates: true }),
        'save chat list',
      );
    },
    async countThreads(jobId) {
      const { count, error } = await admin.from('import_threads').select('external_id', { count: 'exact', head: true }).eq('job_id', jobId);
      if (error) throw new Error(`count chats: ${error.message}`);
      return count ?? 0;
    },
    async pendingThreads(jobId, limit) {
      return check(
        await admin
          .from('import_threads')
          .select('external_id, customer_external_id, customer_name, customer_username, updated_time')
          .eq('job_id', jobId)
          .eq('status', 'pending')
          .order('updated_time', { ascending: false })
          .limit(limit),
        'next chats',
      ) as never;
    },
    async finishThread(jobId, externalId, error) {
      check(
        await admin.from('import_threads').update({ status: error ? 'failed' : 'done', error }).eq('job_id', jobId).eq('external_id', externalId),
        'finish chat',
      );
    },
    async ingestHistory(payload) {
      const data = check(await admin.rpc('ingest_history', { p: payload }), 'file chat') as { ok: boolean; inserted?: number; reason?: string };
      if (!data.ok) throw new Error(`file chat: ${data.reason}`);
      return data.inserted ?? 0;
    },
    async unsortedPairs(shopId, limit) {
      return check(await admin.from('qa_pairs').select('id, question').eq('shop_id', shopId).is('topic', null).limit(limit), 'unsorted questions') as never;
    },
    async setTopics(shopId, rows) {
      check(await admin.rpc('set_pair_topics', { p_shop: shopId, p: rows }), 'save topics');
    },
    async markChannelBroken(channelId, detail) {
      await admin.from('channels').update({ status: 'needs_reconnect', status_detail: detail }).eq('id', channelId);
    },
  };
}
