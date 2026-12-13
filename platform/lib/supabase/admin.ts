import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseSecretKey, supabaseUrl } from '@/lib/env';

let cached: SupabaseClient | null = null;

/**
 * Server-only client that bypasses row-level security.
 * Use it for webhooks, website chat and sending — never for anything a browser asks for directly
 * without first checking the signed-in user's access with the user client.
 */
export function adminClient(): SupabaseClient {
  if (!cached) {
    cached = createClient(supabaseUrl(), supabaseSecretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
