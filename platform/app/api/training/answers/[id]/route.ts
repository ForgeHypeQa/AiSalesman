import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Staff verdict on one drafted answer: approve it (optionally with corrected text), reject it, or put it back. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const input = (await request.json().catch(() => ({}))) as { status?: unknown; answer?: unknown };
  if (input.status !== 'approved' && input.status !== 'rejected' && input.status !== 'draft') {
    return NextResponse.json({ error: 'Choose Correct, Fix or Wrong.' }, { status: 400 });
  }
  const answer = typeof input.answer === 'string' && input.answer.trim() ? input.answer.trim() : null;
  if (answer && answer.length > 2000) return NextResponse.json({ error: 'Keep an answer under 2,000 characters.' }, { status: 400 });

  // The database function checks that the answer belongs to the signed-in user's shop.
  const { data, error } = await session.supabase.rpc('review_answer', { p_id: id, p_status: input.status, p_answer: answer });
  if (error) return NextResponse.json({ error: 'That answer could not be updated.' }, { status: 404 });
  return NextResponse.json({ answer: data });
}
