import 'server-only';
import { redirect } from 'next/navigation';
import { userClient } from '@/lib/supabase/server';

export interface Shop {
  id: string;
  name: string;
  role: 'owner' | 'manager' | 'agent';
}

/** Who is signed in, and which shop they belong to (null when they have not created one yet). */
export async function getSession() {
  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return { supabase, user: null, shop: null as Shop | null };

  const { data: member } = await supabase
    .from('shop_members')
    .select('role, shop:shops(id, name)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  const shopRow = member?.shop as unknown as { id: string; name: string } | null | undefined;
  const shop: Shop | null = shopRow ? { id: shopRow.id, name: shopRow.name, role: member!.role } : null;
  return { supabase, user, shop };
}

/** For pages: sends visitors to sign-in or shop setup when needed. */
export async function requireShop() {
  const session = await getSession();
  if (!session.user) redirect('/login');
  if (!session.shop) redirect('/onboarding');
  return { supabase: session.supabase, user: session.user, shop: session.shop };
}

/** For API routes: returns null instead of redirecting. */
export async function apiSession() {
  const session = await getSession();
  if (!session.user || !session.shop) return null;
  return { supabase: session.supabase, user: session.user, shop: session.shop };
}
