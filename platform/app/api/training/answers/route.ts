import { NextResponse, type NextRequest } from 'next/server';
import { apiSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Drafted answers, by review status. */
export async function GET(request: NextRequest) {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const wanted = request.nextUrl.searchParams.get('status');
  const status = wanted === 'approved' || wanted === 'rejected' ? wanted : 'draft';

  const { data, error } = await session.supabase
    .from('learned_answers')
    .select('id, topic, question, answer, draft_answer, note, status, evidence_count, reviewed_at, created_at')
    .eq('shop_id', session.shop.id)
    .eq('status', status)
    .order('evidence_count', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ answers: data ?? [] });
}
