import { NextResponse } from 'next/server';
import { apiSession, type Shop } from '@/lib/auth';
import { aiConfigured, AiError, askForJson } from '@/lib/ai/claude';
import { adminClient } from '@/lib/supabase/admin';
import { ANSWER_SCHEMA, buildUserPrompt, estimateCost, MAX_PAIRS, MIN_PAIRS, SKIPPED_TOPICS, SYSTEM_PROMPT, toDrafts, type Pair } from '@/lib/training/learn';
import type { SupabaseClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** The staff-answered pairs of one topic that the AI will study, newest first. */
async function pairsFor(supabase: SupabaseClient, shop: Shop, topic: string): Promise<Pair[]> {
  const { data } = await supabase
    .from('qa_pairs')
    .select('id, question, answer, asked_at')
    .eq('shop_id', shop.id)
    .eq('topic', topic)
    .eq('answered_by', 'staff')
    .order('asked_at', { ascending: false })
    .limit(MAX_PAIRS);
  return (data ?? []) as Pair[];
}

/** What learning would cover and roughly cost, before anything is sent to the AI. */
export async function GET() {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const { data: overview, error } = await session.supabase.rpc('training_overview', { p_shop: session.shop.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const candidates = ((overview?.topics ?? []) as { topic: string; answered: number }[]).filter(
    (t) => !SKIPPED_TOPICS.includes(t.topic) && t.answered >= MIN_PAIRS,
  );

  const topics: { topic: string; pairs: number; characters: number }[] = [];
  for (const t of candidates) {
    const pairs = await pairsFor(session.supabase, session.shop, t.topic);
    if (pairs.length < MIN_PAIRS) continue;
    topics.push({ topic: t.topic, pairs: pairs.length, characters: buildUserPrompt(session.shop.name, t.topic, pairs).length });
  }
  return NextResponse.json({
    ready: aiConfigured(),
    topics: topics.map(({ topic, pairs }) => ({ topic, pairs })),
    pairs: topics.reduce((sum, t) => sum + t.pairs, 0),
    estimate: estimateCost(topics),
  });
}

/** Drafts answers for one topic. The screen calls this once per topic so each call stays short. */
export async function POST(request: Request) {
  const session = await apiSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (session.shop.role === 'agent') {
    return NextResponse.json({ error: 'Only the shop owner or a manager can start learning.' }, { status: 403 });
  }
  if (!aiConfigured()) return NextResponse.json({ error: 'AI is not switched on for this deployment yet.' }, { status: 503 });

  const input = (await request.json().catch(() => ({}))) as { topic?: unknown };
  const topic = typeof input.topic === 'string' && /^[a-z_]{2,30}$/.test(input.topic) ? input.topic : null;
  if (!topic || SKIPPED_TOPICS.includes(topic)) return NextResponse.json({ error: 'Choose a topic.' }, { status: 400 });

  const pairs = await pairsFor(session.supabase, session.shop, topic);
  if (pairs.length < MIN_PAIRS) return NextResponse.json({ saved: 0, skipped: 'Too few answered questions on this topic.' });

  try {
    const { data, usage } = await askForJson({
      system: SYSTEM_PROMPT,
      user: buildUserPrompt(session.shop.name, topic, pairs),
      schema: ANSWER_SCHEMA,
    });
    const drafts = toDrafts(data, pairs);
    const { data: saved, error } = await adminClient().rpc('save_learned_answers', {
      p_shop: session.shop.id,
      p_topic: topic,
      p_answers: drafts,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ saved, drafted: drafts.length, usage });
  } catch (error) {
    const message = error instanceof AiError ? error.message : 'The AI could not be reached.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
