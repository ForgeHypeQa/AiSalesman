import { after } from 'next/server';
import { adminClient } from '@/lib/supabase/admin';
import { enrichContacts, fileEvents } from '@/lib/inbox/ingest';
import { normalize } from '@/lib/meta/normalize';
import { verifySignature } from '@/lib/meta/signature';

export const dynamic = 'force-dynamic';

/**
 * Meta calls this address once when you save the webhook in the app dashboard.
 * We answer with the challenge only when the verify token matches ours.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const expected = process.env.META_VERIFY_TOKEN;
  if (expected && params.get('hub.mode') === 'subscribe' && params.get('hub.verify_token') === expected) {
    return new Response(params.get('hub.challenge') ?? '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

/** Every new message and comment on a connected Page or Instagram account arrives here. */
export async function POST(request: Request) {
  const raw = await request.text();
  const secret = process.env.META_APP_SECRET ?? '';
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'), secret)) {
    return new Response('Invalid signature', { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('Bad request', { status: 400 });
  }

  const events = normalize(payload);
  if (events.length === 0) return new Response('EVENT_RECEIVED');

  try {
    const admin = adminClient();
    const summary = await fileEvents(admin, events, payload);
    // Names and photos are looked up after Meta has its answer, so the webhook stays fast.
    if (summary.toEnrich.length > 0) after(() => enrichContacts(admin, summary.toEnrich));
    return new Response('EVENT_RECEIVED');
  } catch (error) {
    // A 500 makes Meta deliver the same events again later, so nothing is lost while the database is down.
    console.error('[meta webhook]', error);
    return new Response('Temporary failure', { status: 500 });
  }
}
