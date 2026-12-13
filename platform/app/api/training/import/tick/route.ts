import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';
import { adminClient } from '@/lib/supabase/admin';
import { runImportSlice } from '@/lib/training/importer';
import { supabaseImportStore } from '@/lib/training/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * Does a few seconds of import work for the signed-in user's shop.
 * The training screen calls this in a loop while it is open; /api/cron/import does the same on a timer.
 */
export async function POST() {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  try {
    const job = await runImportSlice(supabaseImportStore(adminClient()), session.shop.id);
    return NextResponse.json({ worked: Boolean(job), status: job?.status ?? null });
  } catch (error) {
    console.error('[import tick]', error);
    return NextResponse.json({ error: 'The import hit a problem and will try again.' }, { status: 500 });
  }
}
