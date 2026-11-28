/**
 * Account + profile helpers on top of Supabase Auth.
 *
 * Everyone gets an account silently on first launch (anonymous sign-in),
 * so groups, invites and push work with zero sign-up friction.
 * "Save your account" later attaches an email + password to the SAME
 * account, so nothing is lost.
 */
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { PaymentMethod } from '@/lib/payments';

export type Profile = {
  id: string;
  name: string;
  avatar?: string;
  phone?: string;
  country?: string;
  defaultCurrency?: string;
  paymentMethods: PaymentMethod[];
  /** has a name and at least one way to get paid */
  complete: boolean;
};

export async function loadProfile(userId: string): Promise<Profile | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error || !data) return null;
  const pm: PaymentMethod[] = Array.isArray(data.payment_methods) ? data.payment_methods : [];
  return {
    id: data.id,
    name: data.display_name,
    avatar: data.avatar_url ?? undefined,
    phone: data.phone ?? undefined,
    country: data.country ?? undefined,
    defaultCurrency: data.default_currency ?? undefined,
    paymentMethods: pm,
    complete: !!data.display_name && data.display_name !== 'Friend' && pm.length > 0,
  };
}

export async function isAnonymousSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return !!data.session?.user?.is_anonymous;
}

/**
 * Create a guest account if there is no session yet.
 * Requires "Allow anonymous sign-ins" in Supabase → Authentication → Sign In / Providers.
 */
export async function ensureSession() {
  if (!isSupabaseConfigured()) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const { data: anon, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return anon.session;
}

/**
 * Guest → real account, keeping the same user id (and all groups).
 * Supabase emails a code; confirm it with verifyEmailUpgrade().
 */
export async function startEmailUpgrade(email: string, password: string, name?: string) {
  const { error } = await supabase.auth.updateUser({
    email: email.trim().toLowerCase(),
    password,
    data: name ? { name } : undefined,
  });
  if (error) throw error;
}

export async function verifyEmailUpgrade(email: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token,
    type: 'email_change',
  });
  if (error) throw error;
  return data;
}
