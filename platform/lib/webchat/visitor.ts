import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Channel } from '@/lib/types';

/**
 * A website visitor is identified by a long random token their browser keeps.
 * Only its hash is stored, so nobody reading the database can open a visitor's chat.
 */
export function visitorId(token: string | null): string | null {
  if (!token || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) return null;
  return 'v_' + createHash('sha256').update(token).digest('hex').slice(0, 40);
}

export async function findWidgetChannel(admin: SupabaseClient, key: string): Promise<Channel | null> {
  if (!/^wk_[a-f0-9]{32}$/.test(key)) return null;
  const { data } = await admin
    .from('channels')
    .select('*, shop:shops(name)')
    .eq('kind', 'webchat')
    .eq('external_id', key)
    .eq('status', 'active')
    .maybeSingle();
  return (data as Channel | null) ?? null;
}
