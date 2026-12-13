import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { adminClient } from '@/lib/supabase/admin';
import { runImportSlice } from '@/lib/training/importer';
import { supabaseImportStore } from '@/lib/training/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Keeps imports moving when nobody has the training screen open.
 * Call it every minute from a scheduler, with the header  Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response('Forbidden', { status: 403 });
  }

  const store = supabaseImportStore(adminClient());
  const started = Date.now();
  let slices = 0;
  try {
    // Work for up to 45 seconds, across every shop that has an import waiting.
    while (Date.now() - started < 45_000) {
      const job = await runImportSlice(store, null, { budgetMs: 8000 });
      if (!job) break;
      slices++;
    }
    return NextResponse.json({ slices });
  } catch (error) {
    console.error('[import cron]', error);
    return NextResponse.json({ slices, error: 'stopped early' }, { status: 500 });
  }
}
