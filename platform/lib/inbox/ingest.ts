import type { SupabaseClient } from '@supabase/supabase-js';
import type { InboxEvent, IngestEvent } from '@/lib/meta/normalize';
import { getProfile } from '@/lib/meta/graph';

export interface IngestResult {
  ok: boolean;
  reason?: string;
  duplicate?: boolean;
  shop_id?: string;
  channel_id?: string;
  conversation_id?: string;
  contact_id?: string;
  message_id?: string;
}

export interface IngestSummary {
  filed: number;
  duplicates: number;
  skipped: number;
  /** Contacts that arrived without a name, to look up after the webhook has been answered. */
  toEnrich: { event: IngestEvent; result: IngestResult }[];
}

/**
 * Files normalized webhook events through the database functions.
 * Throws when the database itself fails, so the webhook can answer 500 and Meta retries later.
 */
export async function fileEvents(admin: SupabaseClient, events: InboxEvent[], rawPayload: unknown): Promise<IngestSummary> {
  const summary: IngestSummary = { filed: 0, duplicates: 0, skipped: 0, toEnrich: [] };

  for (const event of events) {
    if (event.type === 'amend') {
      const { error } = await admin.rpc('amend_message', {
        p_channel_kind: event.channel_kind,
        p_channel_external_id: event.channel_external_id,
        p_external_id: event.external_id,
        p_body: event.body ?? null,
        p_deleted: event.deleted,
      });
      if (error) throw new Error(`amend_message failed: ${error.message}`);
      continue;
    }

    const { type: _type, ...payload } = event;
    void _type;
    const { data, error } = await admin.rpc('ingest_message', { p: payload });
    if (error) throw new Error(`ingest_message failed: ${error.message}`);
    const result = data as IngestResult;

    if (!result.ok) {
      summary.skipped++;
      // A page reply to a comment we never saw is normal; an unknown page is worth keeping for debugging.
      if (result.reason === 'unknown_channel') {
        await admin.from('webhook_failures').insert({ source: 'meta', reason: result.reason, payload: rawPayload });
      }
      continue;
    }
    if (result.duplicate) {
      summary.duplicates++;
      continue;
    }
    summary.filed++;
    if (event.message.direction === 'in' && event.kind === 'message' && !event.contact?.name) {
      summary.toEnrich.push({ event, result });
    }
  }
  return summary;
}

/** Fills in the customer's name and photo for message threads. Failures are ignored: the chat still works. */
export async function enrichContacts(admin: SupabaseClient, items: IngestSummary['toEnrich']) {
  for (const { event, result } of items) {
    try {
      if (!result.contact_id || !result.channel_id || !event.contact) continue;
      const { data: contact } = await admin.from('contacts').select('name').eq('id', result.contact_id).maybeSingle();
      if (!contact || contact.name) continue;
      const { data: secret } = await admin
        .from('channel_secrets')
        .select('access_token')
        .eq('channel_id', result.channel_id)
        .maybeSingle();
      if (!secret) continue;
      const profile = await getProfile(event.channel_kind, event.contact.external_id, secret.access_token);
      if (profile.name || profile.username || profile.avatar_url) {
        await admin.from('contacts').update(profile).eq('id', result.contact_id);
      }
    } catch {
      // Profile lookups are optional.
    }
  }
}
