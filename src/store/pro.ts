import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Launch plan: everything is free while we grow (no paywall, no fake
 * checkout). Flip PAYWALL_ENABLED once real store billing (RevenueCat /
 * Google Play Billing) is wired in.
 */
export const PAYWALL_ENABLED = false;

/**
 * Fairpay Monetization Engine (later):
 * - Trip Pass: ₹49 one-time micro-pass for single trip/group
 * - Fairpay Pro: ₹399/year unlimited for all trips + AI line-item split + GST exports
 */
type ProStore = {
  isPro: boolean;
  unlockedTripIds: string[];
  unlockPro: () => void;
  resetPro: () => void;
  unlockTrip: (tripId: string) => void;
  isTripUnlocked: (tripId?: string) => boolean;
};

export const TRIP_PASS_PRICE_LABEL = '₹49 / trip';
export const PRO_PRICE_LABEL = '₹399 / year';

export const TRIP_PASS_FEATURES = [
  'Unlimited branded PDF reports for this trip',
  'WhatsApp batch settle (notify all unpaid friends in 1-tap)',
  'AI receipt scanner for group cafe/restaurant bills',
  'Automated WhatsApp payment reminders',
] as const;

export const PRO_FEATURES = [
  'All Trip Pass features across UNLIMITED trips',
  'AI receipt scan → line-item split per friend',
  'Corporate GST / reimbursement invoice PDF generator',
  'Cashback tracking directly into group pots',
  'Priority custom WhatsApp message templates',
] as const;

export const useProStore = create<ProStore>()(
  persist(
    (set, get) => ({
      isPro: !PAYWALL_ENABLED,
      unlockedTripIds: [],
      unlockPro: () => set({ isPro: true }),
      resetPro: () => set({ isPro: !PAYWALL_ENABLED, unlockedTripIds: [] }),
      unlockTrip: (tripId: string) =>
        set((s) => ({
          unlockedTripIds: s.unlockedTripIds.includes(tripId)
            ? s.unlockedTripIds
            : [...s.unlockedTripIds, tripId],
        })),
      isTripUnlocked: (tripId?: string) => {
        if (!PAYWALL_ENABLED || get().isPro) return true;
        if (!tripId) return false;
        return get().unlockedTripIds.includes(tripId);
      },
    }),
    {
      name: 'fairpay-pro',
      storage: createJSONStorage(() => AsyncStorage),
      // never let an old "unlocked by fake checkout" flag matter, and keep
      // everyone unlocked while the paywall is off
      merge: (persisted: any, current) => ({
        ...current,
        ...(persisted ?? {}),
        isPro: !PAYWALL_ENABLED || false,
      }),
    },
  ),
);
