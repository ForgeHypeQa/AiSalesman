import { NextResponse, type NextRequest } from 'next/server';
import { apiSession } from '@/lib/auth';
import { appUrl } from '@/lib/env';
import { exchangeCode, listPages, subscribePage } from '@/lib/meta/graph';
import { readState } from '@/lib/meta/state';
import { adminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/**
 * Facebook sends the shop owner back here after they approve.
 * For every Page they ticked: store its token, switch on webhooks, and add the linked Instagram account.
 */
export async function GET(request: NextRequest) {
  const origin = appUrl(request);
  const done = (query: string) => {
    const response = NextResponse.redirect(`${origin}/channels?${query}`);
    response.cookies.delete({ name: 'meta_connect', path: '/api/meta' });
    return response;
  };

  const params = request.nextUrl.searchParams;
  if (params.get('error')) return done('error=cancelled');

  const session = await apiSession();
  if (!session) return NextResponse.redirect(`${origin}/login`);
  const state = readState(params.get('state'), request.cookies.get('meta_connect')?.value);
  const code = params.get('code');
  if (!state || !code || state.shop !== session.shop.id || state.user !== session.user.id) {
    return done('error=expired');
  }

  try {
    const userToken = await exchangeCode(code, `${origin}/api/meta/callback`);
    const pages = await listPages(userToken);
    if (pages.length === 0) return done('error=no_pages');

    const admin = adminClient();
    let connected = 0;
    let taken = 0;
    for (const page of pages) {
      const { data, error } = await admin.rpc('connect_channel', {
        p_shop: session.shop.id,
        p_kind: 'messenger',
        p_external_id: page.id,
        p_name: page.name,
        p_meta: {},
        p_token: page.access_token,
      });
      if (error) throw new Error(error.message);
      if (!data.ok) {
        taken++;
        continue;
      }
      await subscribePage(page.id, page.access_token);
      connected++;

      if (page.instagram) {
        const ig = await admin.rpc('connect_channel', {
          p_shop: session.shop.id,
          p_kind: 'instagram',
          p_external_id: page.instagram.id,
          p_name: page.instagram.username ? `@${page.instagram.username}` : (page.instagram.name ?? 'Instagram'),
          p_meta: { page_id: page.id, username: page.instagram.username ?? null },
          p_token: page.access_token,
        });
        if (ig.error) throw new Error(ig.error.message);
        if (ig.data.ok) connected++;
        else taken++;
      }
    }
    return done(`connected=${connected}&taken=${taken}`);
  } catch (error) {
    console.error('[meta connect]', error);
    return done('error=failed');
  }
}
