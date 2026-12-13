'use server';
import { redirect } from 'next/navigation';
import { userClient } from '@/lib/supabase/server';

export interface FormState {
  error?: string;
  notice?: string;
}

function read(form: FormData) {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  return { email, password };
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const { email, password } = read(form);
  if (!email || !password) return { error: 'Enter your email and password.' };
  const supabase = await userClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: 'That email and password do not match an account.' };
  redirect('/inbox');
}

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const { email, password } = read(form);
  if (!email || password.length < 8) return { error: 'Use a valid email and a password of at least 8 characters.' };
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return { error: error.message };
  if (!data.session) return { notice: 'Check your email for a confirmation link, then sign in here.' };
  redirect('/onboarding');
}
