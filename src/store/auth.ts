import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { CurrencyCode } from '@/lib/currency';
import { currencyForRegion } from '@/lib/currency';
import { deviceRegion } from '@/lib/locale';
import type { PaymentMethod } from '@/lib/payments';
import { fromLegacyUpi } from '@/lib/payments';

type AuthUser = {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  avatar?: string;
  upiId?: string;
  paymentMethods?: PaymentMethod[];
  /** guest account created automatically on first launch */
  isAnonymous?: boolean;
};

type AuthStore = {
  user: AuthUser | null;
  session: Session | null;
  /** true only for saved accounts (email / Google), not guests */
  isLoggedIn: boolean;

  name: string;
  email: string;
  phone: string;
  avatar: string;
  /** @deprecated prefer paymentMethods */
  upiId: string;
  preferredCurrency: CurrencyCode;
  country: string;
  paymentMethods: PaymentMethod[];
  onboardingDone: boolean;
  questionsDone: boolean;
  showWelcomeModal: boolean;

  setShowWelcomeModal: (show: boolean) => void;
  setUser: (user: AuthUser | null) => void;
  setSession: (session: Session | null) => void;
  setOnboardingDone: (done: boolean) => void;
  /** @deprecated */
  login: (email: string, name?: string) => void;
  /** @deprecated */
  signup: (name: string, email: string) => void;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<boolean>;
  completeOnboarding: () => void;
  completeQuestions: () => void;
  updateProfile: (data: {
    name?: string;
    upiId?: string;
    phone?: string;
    email?: string;
    avatar?: string;
    preferredCurrency?: CurrencyCode;
    country?: string;
    paymentMethods?: PaymentMethod[];
  }) => void;
  updatePaymentMethods: (methods: PaymentMethod[]) => void;
};

function pushProfile(patch: Parameters<AuthStore['updateProfile']>[0], methods?: PaymentMethod[]) {
  const s = useAuthStore.getState();
  const userId = s.user?.id;
  if (!userId) return;
  try {
    const { useOutbox } = require('@/lib/db/outbox');
    useOutbox.getState().enqueue({
      kind: 'updateProfile',
      args: [userId, {
        ...(patch.name !== undefined ? { displayName: patch.name.trim() } : {}),
        ...(patch.avatar !== undefined ? { avatarUrl: patch.avatar || null } : {}),
        ...(patch.preferredCurrency !== undefined ? { defaultCurrency: patch.preferredCurrency } : {}),
        ...(patch.country !== undefined ? { country: patch.country || null } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone || null } : {}),
        ...(methods !== undefined ? { paymentMethods: methods } : {}),
      }],
    });
    const { useTripStore } = require('./trips');
    setTimeout(() => useTripStore.getState().sync().catch(() => {}), 50);
  } catch {
    // stores not ready yet
  }
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      session: null,
      isLoggedIn: false,

      name: '',
      email: '',
      phone: '',
      avatar: '',
      upiId: '',
      // first launch: guess from the phone's region (₹ in India, $ in the US, € in Germany…)
      preferredCurrency: currencyForRegion(deviceRegion()),
      country: deviceRegion(),
      paymentMethods: [],
      onboardingDone: false,
      questionsDone: false,
      showWelcomeModal: false,
      setShowWelcomeModal: (show) => set({ showWelcomeModal: show }),

      setUser: (user) =>
        set((s) => {
          const payMethods = user?.paymentMethods?.length ? user.paymentMethods : s.paymentMethods;
          return {
            user,
            isLoggedIn: !!user && !user.isAnonymous,
            name: user?.name || s.name,
            email: user?.email || (user ? s.email : ''),
            avatar: user?.avatar ?? s.avatar,
            paymentMethods: payMethods,
            upiId: payMethods.find((p) => p.rail === 'upi')?.handle || s.upiId,
          };
        }),

      setSession: (session) => set({ session }),
      setOnboardingDone: (done) => set({ onboardingDone: done }),

      login: (email, name) => set({ email, name: name || email.split('@')[0] || 'Friend' }),
      signup: (name, email) => set({ name: name.trim() || 'Friend', email: email.trim() }),

      logout: async () => {
        try {
          const { useTripStore } = require('./trips');
          useTripStore.getState().reset();
        } catch {}
        await supabase.auth.signOut();
        set({
          user: null,
          session: null,
          isLoggedIn: false,
          email: '',
          phone: '',
          avatar: '',
          showWelcomeModal: false,
        });
        // a fresh guest account is created by the session bootstrap
        try {
          const { startSessionSync } = require('@/lib/session');
          startSessionSync();
        } catch {}
      },

      // App Store 5.1.1(v) / Play policy: in-app account deletion
      deleteAccount: async () => {
        try {
          if (get().user?.id && isSupabaseConfigured()) {
            const { deleteMyAccount } = require('@/lib/db/remote');
            await deleteMyAccount();
          }
        } catch (err) {
          console.warn('Error deleting account on server:', err);
          return false;
        }
        try {
          const { useTripStore } = require('./trips');
          useTripStore.getState().reset();
        } catch {}
        await supabase.auth.signOut().catch(() => {});
        set({
          user: null,
          session: null,
          isLoggedIn: false,
          name: '',
          email: '',
          phone: '',
          avatar: '',
          upiId: '',
          paymentMethods: [],
          showWelcomeModal: false,
          onboardingDone: false,
          questionsDone: false,
        });
        return true;
      },

      completeOnboarding: () => set({ onboardingDone: true }),
      completeQuestions: () => set({ questionsDone: true }),

      updateProfile: (data) => {
        let methods: PaymentMethod[] | undefined;
        set((s) => {
          let paymentMethods = s.paymentMethods;
          let upiId = s.upiId;
          if (data.paymentMethods !== undefined) {
            paymentMethods = data.paymentMethods;
            upiId = data.paymentMethods.find((p) => p.rail === 'upi')?.handle ?? '';
            methods = paymentMethods;
          } else if (data.upiId !== undefined) {
            upiId = data.upiId.trim();
            paymentMethods = fromLegacyUpi(upiId);
            methods = paymentMethods;
          }
          const name = data.name?.trim() || s.name;
          const email = data.email !== undefined ? data.email.trim() : s.email;
          const avatar = data.avatar !== undefined ? data.avatar : s.avatar;
          return {
            user: s.user ? { ...s.user, name, email, avatar, paymentMethods } : null,
            name,
            phone: data.phone !== undefined ? data.phone.trim() : s.phone,
            email,
            avatar,
            preferredCurrency: data.preferredCurrency ?? s.preferredCurrency,
            country: data.country ?? s.country,
            upiId,
            paymentMethods,
          };
        });
        pushProfile(data, methods);
      },

      updatePaymentMethods: (methods) => {
        set({ paymentMethods: methods, upiId: methods.find((p) => p.rail === 'upi')?.handle ?? '' });
        pushProfile({}, methods);
      },
    }),
    {
      name: 'fairpay-auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => {
        const { session, ...rest } = s;
        return rest;
      },
    },
  ),
);

// Keep the store in step with Supabase Auth (guest or saved account).
if (isSupabaseConfigured()) {
  supabase.auth.onAuthStateChange((_event, session) => {
    const store = useAuthStore.getState();
    store.setSession(session);
    if (session?.user) {
      const md = session.user.user_metadata ?? {};
      store.setUser({
        id: session.user.id,
        email: session.user.email ?? '',
        name: md.full_name || md.name || undefined,
        avatar: md.avatar_url || md.picture || undefined,
        isAnonymous: !!session.user.is_anonymous,
      });
    } else {
      store.setUser(null);
    }
  });
}
