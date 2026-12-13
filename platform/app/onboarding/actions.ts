'use server';
import { redirect } from 'next/navigation';
import { userClient } from '@/lib/supabase/server';

export async function createShop(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const name = String(form.get('name') ?? '').trim();
  if (name.length < 2 || name.length > 120) return { error: 'Enter the shop name (2 to 120 characters).' };
  const supabase = await userClient();
  const { error } = await supabase.rpc('create_shop', { p_name: name });
  if (error) return { error: error.message };
  redirect('/channels?welcome=1');
}
