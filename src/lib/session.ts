/**
 * App-wide sync loop:
 *  1. make sure we have an account (guest if needed)
 *  2. push queued changes + pull groups
 *  3. live updates via Supabase Realtime, re-sync on foreground / reconnect
 *  4. register for push notifications
 */
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { ensureSession, loadProfile } from '@/lib/account';
import { subscribeToMyGroups } from '@/lib/db/remote';
import { registerForPush } from '@/lib/push';
import { useAuthStore } from '@/store/auth';
import { useTripStore } from '@/store/trips';

let started = false;
let unsubRealtime: (() => void) | null = null;
let debounce: ReturnType<typeof setTimeout> | null = null;

function syncSoon(ms = 400) {
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => {
    useTripStore.getState().sync().catch(() => {});
  }, ms);
}

async function onSignedIn(userId: string) {
  // pull profile → local store (only fills blanks; local edits win until synced)
  const p = await loadProfile(userId).catch(() => null);
  const a = useAuthStore.getState();
  if (p) {
    const patch: Record<string, any> = {};
    if (p.name && p.name !== 'Friend' && (!a.name || a.name === 'Friend')) patch.name = p.name;
    if (p.paymentMethods.length && !a.paymentMethods.length) patch.paymentMethods = p.paymentMethods;
    if (Object.keys(patch).length) {
      useAuthStore.setState({
        ...(patch.name ? { name: patch.name } : {}),
        ...(patch.paymentMethods
          ? { paymentMethods: patch.paymentMethods, upiId: patch.paymentMethods.find((x: any) => x.rail === 'upi')?.handle ?? '' }
          : {}),
      });
    }
    // first launch as guest: tell the server the name typed during onboarding
    if ((!p.name || p.name === 'Friend') && a.name) {
      a.updateProfile({ name: a.name, paymentMethods: a.paymentMethods });
    }
  }
  unsubRealtime?.();
  unsubRealtime = subscribeToMyGroups(() => syncSoon());
  await useTripStore.getState().sync();
  registerForPush(userId).catch(() => {});
}

export function startSessionSync() {
  if (!isSupabaseConfigured()) return;
  ensureSession()
    .then((s) => {
      if (s?.user) onSignedIn(s.user.id).catch(() => {});
    })
    .catch((e) => {
      console.warn('[session] could not start session:', e?.message);
      useTripStore.setState({ error: 'Offline — changes will sync when you are back online' });
    });

  if (started) return;
  started = true;

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session?.user) onSignedIn(session.user.id).catch(() => {});
    if (event === 'SIGNED_OUT') {
      unsubRealtime?.();
      unsubRealtime = null;
    }
  });

  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
      syncSoon(100);
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });

  let wasOnline = true;
  NetInfo.addEventListener((s) => {
    const online = s.isConnected !== false;
    if (online && !wasOnline) syncSoon(100);
    wasOnline = online;
  });
}
