import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';
import { adminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Stops an import. Chats that were already read stay. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (session.shop.role === 'agent') return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data, error } = await adminClient()
    .from('import_jobs')
    .update({ status: 'cancelled', finished_at: new Date().toISOString(), locked_until: null })
    .eq('id', id)
    .eq('shop_id', session.shop.id)
    .in('status', ['queued', 'scanning', 'reading', 'organizing'])
    .select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ stopped: (data ?? []).length > 0 });
}
