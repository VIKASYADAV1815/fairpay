/**
 * Store billing through RevenueCat (Google Play Billing / App Store).
 *
 * Billing is OFF until you set EXPO_PUBLIC_RC_ANDROID_KEY (and/or
 * EXPO_PUBLIC_RC_IOS_KEY). With no key, Fairpay stays fully free and no
 * paywall is ever shown — users can never be locked out of something they
 * have no way to pay for.
 *
 * The SDK is loaded lazily so the app still runs in Expo Go; purchases need
 * a dev/preview/production build after `npx expo install react-native-purchases`.
 */
import { Platform } from 'react-native';

export const PRO_PRODUCT_ID = 'fairpay_pro_yearly';
export const TRIP_PASS_PRODUCT_ID = 'fairpay_trip_pass';
export const PRO_ENTITLEMENT = 'pro';

const KEY =
  (Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_RC_IOS_KEY : process.env.EXPO_PUBLIC_RC_ANDROID_KEY) ?? '';

export function isBillingConfigured(): boolean {
  return KEY.trim().length > 0;
}

let sdk: any = null;
let configured = false;

function load(): any | null {
  if (sdk) return sdk;
  try {
    sdk = require('react-native-purchases').default;
  } catch {
    sdk = null; // not installed / Expo Go
  }
  return sdk;
}

export async function initBilling(appUserId?: string | null): Promise<boolean> {
  if (!isBillingConfigured()) return false;
  const p = load();
  if (!p) return false;
  try {
    if (!configured) {
      p.configure({ apiKey: KEY, appUserID: appUserId ?? undefined });
      configured = true;
    } else if (appUserId) {
      await p.logIn(appUserId);
    }
    return true;
  } catch {
    return false;
  }
}

export type PlanPrices = { pro?: string; tripPass?: string };

/** Localised store prices (₹ in India, $ in the US …). */
export async function loadPrices(): Promise<PlanPrices> {
  const p = load();
  if (!p || !configured) return {};
  try {
    const subs = await p.getProducts([PRO_PRODUCT_ID], 'subs');
    const once = await p.getProducts([TRIP_PASS_PRODUCT_ID], 'inapp');
    return { pro: subs?.[0]?.priceString, tripPass: once?.[0]?.priceString };
  } catch {
    return {};
  }
}

export async function hasProEntitlement(): Promise<boolean> {
  const p = load();
  if (!p || !configured) return false;
  try {
    const info = await p.getCustomerInfo();
    return Boolean(info?.entitlements?.active?.[PRO_ENTITLEMENT]);
  } catch {
    return false;
  }
}

export type PurchaseResult = { ok: true } | { ok: false; cancelled?: boolean; reason: string };

async function buy(productId: string, category: 'subs' | 'inapp'): Promise<PurchaseResult> {
  const p = load();
  if (!p || !configured) return { ok: false, reason: 'Purchases need the installed app, not Expo Go.' };
  try {
    const products = await p.getProducts([productId], category);
    if (!products?.length) return { ok: false, reason: 'This plan is not available right now.' };
    await p.purchaseStoreProduct(products[0]);
    return { ok: true };
  } catch (e: any) {
    if (e?.userCancelled) return { ok: false, cancelled: true, reason: 'Cancelled' };
    return { ok: false, reason: e?.message ?? 'Purchase failed. You were not charged.' };
  }
}

export const purchasePro = () => buy(PRO_PRODUCT_ID, 'subs');
export const purchaseTripPass = () => buy(TRIP_PASS_PRODUCT_ID, 'inapp');

export async function restorePurchases(): Promise<boolean> {
  const p = load();
  if (!p || !configured) return false;
  try {
    const info = await p.restorePurchases();
    return Boolean(info?.entitlements?.active?.[PRO_ENTITLEMENT]);
  } catch {
    return false;
  }
}
