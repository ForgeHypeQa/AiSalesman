import { NextResponse } from 'next/server';
import { adminClient } from '@/lib/supabase/admin';
import { findWidgetChannel } from '@/lib/webchat/visitor';

export const dynamic = 'force-dynamic';

/** Public details the chat window needs before the first message: the shop's name and greeting. */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const channel = await findWidgetChannel(adminClient(), key);
  if (!channel) return NextResponse.json({ error: 'This chat is not available.' }, { status: 404 });
  const shop = (channel as unknown as { shop?: { name?: string } }).shop;
  return NextResponse.json({
    shop: shop?.name ?? 'Shop',
    greeting: channel.meta?.greeting ?? 'Hi! Ask us anything — we usually reply within a few minutes.',
  });
}
