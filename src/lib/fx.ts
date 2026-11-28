/**
 * Exchange rates for expenses in a currency other than the group's.
 * The rate is saved on the expense, so balances never change later.
 * Sources (free, no key): open.er-api.com, fallback frankfurter.dev (ECB).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

type Cache = { base: string; rates: Record<string, number>; at: number };
const KEY = (base: string) => `fairpay-fx-${base}`;
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

async function fetchJson(url: string, ms = 6000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function loadRates(base: string): Promise<Cache | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY(base));
    const cached: Cache | null = raw ? JSON.parse(raw) : null;
    if (cached && Date.now() - cached.at < MAX_AGE_MS) return cached;

    let rates: Record<string, number> | undefined;
    try {
      const j = await fetchJson(`https://open.er-api.com/v6/latest/${base}`);
      if (j?.result === 'success' && j.rates) rates = j.rates;
    } catch {}
    if (!rates) {
      try {
        const j = await fetchJson(`https://api.frankfurter.dev/v1/latest?base=${base}`);
        if (j?.rates) rates = { ...j.rates, [base]: 1 };
      } catch {}
    }
    if (!rates) return cached; // stale is better than nothing
    const next = { base, rates, at: Date.now() };
    AsyncStorage.setItem(KEY(base), JSON.stringify(next)).catch(() => {});
    return next;
  } catch {
    return null;
  }
}

/**
 * Rate to multiply an amount in `from` by to get `to`.
 * Returns null when offline and nothing cached — the UI then asks the user.
 */
export async function getFxRate(from: string, to: string): Promise<number | null> {
  if (from === to) return 1;
  const c = await loadRates(from);
  const r = c?.rates?.[to];
  return typeof r === 'number' && r > 0 ? r : null;
}
