import { NextResponse, type NextRequest } from 'next/server';
import { apiSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const PAGE = 20;

/** Example questions for one topic, newest first, with how the shop answered. */
export async function GET(request: NextRequest) {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const topic = params.get('topic');
  const state = params.get('state');
  const page = Math.max(0, Math.min(500, Number(params.get('page')) || 0));

  let query = session.supabase
    .from('qa_pairs')
    .select('id, conversation_id, kind, question, answer, answered_by, asked_at, response_seconds, topic')
    .eq('shop_id', session.shop.id)
    .order('asked_at', { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE);
  if (topic && /^[a-z_]{2,30}$/.test(topic)) query = query.eq('topic', topic);
  if (state === 'unanswered') query = query.is('answer', null);
  if (state === 'answered') query = query.not('answer', 'is', null);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = data ?? [];
  return NextResponse.json({ pairs: rows.slice(0, PAGE), more: rows.length > PAGE });
}
