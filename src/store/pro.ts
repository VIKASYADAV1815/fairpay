import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hasProEntitlement, initBilling, isBillingConfigured } from '@/lib/billing';

/**
 * Freemium. The paywall switches itself on only when store billing is
 * configured (EXPO_PUBLIC_RC_* key set). Until then everything is free —
 * nobody is ever locked out of a plan they cannot buy.
 *
 * Free: unlimited groups / expenses / people, notifications, pay links,
 *       currencies, FREE_SCANS_PER_MONTH AI receipt scans.
 * Trip Pass (one trip) / Pro (yearly): unlimited scans, PDF reports, no ads.
 */
export const PAYWALL_ENABLED = isBillingConfigured();
export const FREE_SCANS_PER_MONTH = 5;

export const FREE_FEATURES = [
  'Unlimited groups, people and expenses',
  'Instant notifications when friends add or pay',
  '40+ currencies with live exchange rates',
  'WhatsApp settle with UPI / PayPal pay links',
  `${FREE_SCANS_PER_MONTH} AI receipt scans every month`,
] as const;

export const TRIP_PASS_FEATURES = [
  'One trip, unlocked on your phone',
  'Unlimited AI receipt scans',
  'PDF trip report',
] as const;

export const PRO_FEATURES = [
  'Every trip, every year',
  'Unlimited AI receipt scans',
  'PDF trip reports for all groups',
  'Auto-open sharing after every expense',
  'Priority support',
] as const;

const monthKey = () => new Date().toISOString().slice(0, 7);

type ProStore = {
  isPro: boolean;
  unlockedTripIds: string[];
  scanMonth: string;
  scanCount: number;
  setPro: (v: boolean) => void;
  resetPro: () => void;
  unlockTrip: (tripId: string) => void;
  isTripUnlocked: (tripId?: string) => boolean;
  /** Can this user run another AI scan right now? */
  canScan: (tripId?: string) => boolean;
  scansLeft: () => number;
  /** Auto-open the share screen after each expense (Pro; free while the paywall is off). */
  canAutoShare: () => boolean;
  recordScan: () => void;
  /** Re-check the store entitlement (call on app start / after restore). */
  refresh: (appUserId?: string | null) => Promise<void>;
};

export const useProStore = create<ProStore>()(
  persist(
    (set, get) => ({
      isPro: !PAYWALL_ENABLED,
      unlockedTripIds: [],
      scanMonth: monthKey(),
      scanCount: 0,
      setPro: (v) => set({ isPro: v }),
      resetPro: () => set({ isPro: !PAYWALL_ENABLED, unlockedTripIds: [] }),
      unlockTrip: (tripId) =>
        set((s) => ({
          unlockedTripIds: s.unlockedTripIds.includes(tripId) ? s.unlockedTripIds : [...s.unlockedTripIds, tripId],
        })),
      isTripUnlocked: (tripId) => {
        if (!PAYWALL_ENABLED || get().isPro) return true;
        return Boolean(tripId) && get().unlockedTripIds.includes(tripId as string);
      },
      scansLeft: () => {
        const s = get();
        const used = s.scanMonth === monthKey() ? s.scanCount : 0;
        return Math.max(0, FREE_SCANS_PER_MONTH - used);
      },
      canAutoShare: () => !PAYWALL_ENABLED || get().isPro,
      canScan: (tripId) => {
        if (!PAYWALL_ENABLED || get().isPro) return true;
        if (tripId && get().unlockedTripIds.includes(tripId)) return true;
        return get().scansLeft() > 0;
      },
      recordScan: () =>
        set((s) => {
          const m = monthKey();
          return { scanMonth: m, scanCount: (s.scanMonth === m ? s.scanCount : 0) + 1 };
        }),
      refresh: async (appUserId) => {
        if (!PAYWALL_ENABLED) return;
        if (!(await initBilling(appUserId))) return;
        set({ isPro: await hasProEntitlement() });
      },
    }),
    {
      name: 'fairpay-pro',
      storage: createJSONStorage(() => AsyncStorage),
      // entitlement is re-verified with the store on every start
      merge: (persisted: any, current) => ({
        ...current,
        ...(persisted ?? {}),
        isPro: !PAYWALL_ENABLED,
      }),
      onRehydrateStorage: () => (state) => {
        state?.refresh().catch(() => {});
      },
    },
  ),
);
