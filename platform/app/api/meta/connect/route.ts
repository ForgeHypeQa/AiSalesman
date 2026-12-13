import { NextResponse } from 'next/server';
import { apiSession } from '@/lib/auth';
import { appUrl, metaConfigured } from '@/lib/env';
import { loginUrl } from '@/lib/meta/graph';
import { createState } from '@/lib/meta/state';

export const dynamic = 'force-dynamic';

/** Starts "Connect Facebook & Instagram": sends the shop owner to Facebook's permission dialog. */
export async function GET(request: Request) {
  const origin = appUrl(request);
  const session = await apiSession();
  if (!session) return NextResponse.redirect(`${origin}/login`);
  if (session.shop.role === 'agent') return NextResponse.redirect(`${origin}/channels?error=not_allowed`);
  if (!metaConfigured() || !process.env.STATE_SECRET) {
    return NextResponse.redirect(`${origin}/channels?error=meta_not_set_up`);
  }

  const { state, nonce } = createState(session.shop.id, session.user.id);
  const response = NextResponse.redirect(loginUrl(`${origin}/api/meta/callback`, state));
  response.cookies.set('meta_connect', nonce, {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax',
    maxAge: 900,
    path: '/api/meta',
  });
  return response;
}
