/**
 * Currencies Fairpay supports for groups and individual expenses.
 * A group has one "home" currency for balances; any expense can be in
 * another currency and is converted with the rate saved at entry time.
 */

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN', decimals: 2 },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB', decimals: 2 },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', locale: 'en-AE', decimals: 2 },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', locale: 'en-SA', decimals: 2 },
  { code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', locale: 'en-QA', decimals: 2 },
  { code: 'KWD', symbol: 'KWD', name: 'Kuwaiti Dinar', locale: 'en-KW', decimals: 3 },
  { code: 'OMR', symbol: 'OMR', name: 'Omani Rial', locale: 'en-OM', decimals: 3 },
  { code: 'BHD', symbol: 'BHD', name: 'Bahraini Dinar', locale: 'en-BH', decimals: 3 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU', decimals: 2 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', locale: 'en-NZ', decimals: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', locale: 'en-CA', decimals: 2 },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', locale: 'de-CH', decimals: 2 },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', locale: 'sv-SE', decimals: 2 },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', locale: 'nb-NO', decimals: 2 },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', locale: 'da-DK', decimals: 2 },
  { code: 'PLN', symbol: 'zł', name: 'Polish Złoty', locale: 'pl-PL', decimals: 2 },
  { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', locale: 'cs-CZ', decimals: 2 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', locale: 'tr-TR', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP', decimals: 0 },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', locale: 'zh-CN', decimals: 2 },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', locale: 'en-HK', decimals: 2 },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', locale: 'ko-KR', decimals: 0 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', locale: 'th-TH', decimals: 2 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', locale: 'ms-MY', decimals: 2 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', locale: 'id-ID', decimals: 0 },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', locale: 'en-PH', decimals: 2 },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', locale: 'vi-VN', decimals: 0 },
  { code: 'NPR', symbol: 'Rs', name: 'Nepalese Rupee', locale: 'ne-NP', decimals: 2 },
  { code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', locale: 'en-LK', decimals: 2 },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', locale: 'bn-BD', decimals: 2 },
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', locale: 'en-PK', decimals: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', locale: 'en-ZA', decimals: 2 },
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', locale: 'en-NG', decimals: 2 },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', locale: 'en-KE', decimals: 2 },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', locale: 'en-EG', decimals: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', locale: 'pt-BR', decimals: 2 },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', locale: 'es-MX', decimals: 2 },
  { code: 'ARS', symbol: 'AR$', name: 'Argentine Peso', locale: 'es-AR', decimals: 2 },
  { code: 'COP', symbol: 'COL$', name: 'Colombian Peso', locale: 'es-CO', decimals: 0 },
  { code: 'CLP', symbol: 'CLP$', name: 'Chilean Peso', locale: 'es-CL', decimals: 0 },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]['code'];
export type CurrencyMeta = (typeof CURRENCIES)[number];

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

/** Currencies shown first in pickers */
export const POPULAR_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'];

const BY_CODE = new Map<string, CurrencyMeta>(CURRENCIES.map((c) => [c.code, c]));

export function isCurrencyCode(code?: string | null): code is CurrencyCode {
  return !!code && BY_CODE.has(code.toUpperCase());
}

export function getCurrency(code?: string | null): CurrencyMeta {
  return BY_CODE.get((code ?? '').toUpperCase()) ?? CURRENCIES[0];
}

/** Round to the currency's minor unit (paise, cents; yen has none) */
export function roundMoney(amount: number, code?: string | null): number {
  const f = 10 ** getCurrency(code).decimals;
  return Math.round((amount + Number.EPSILON) * f) / f;
}

/** "₹1,234.50", "$12.00", "¥1,200", "−€5.00" */
export function formatMoney(amount: number, code?: string | null): string {
  const meta = getCurrency(code);
  const abs = Math.abs(amount);
  let formatted: string;
  try {
    formatted = abs.toLocaleString(meta.locale, {
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals,
    });
  } catch {
    formatted = abs.toFixed(meta.decimals);
  }
  const sign = amount < 0 ? '−' : '';
  const sep = /^[A-Za-z]/.test(meta.symbol) || meta.symbol === 'kr' ? ' ' : '';
  return `${sign}${meta.symbol}${sep}${formatted}`;
}

export function currencySymbol(code?: string | null): string {
  return getCurrency(code).symbol;
}

/** Best home currency for a device region (ISO 3166 alpha-2) */
export function currencyForRegion(region?: string | null): CurrencyCode {
  const r = (region ?? '').toUpperCase();
  const map: Record<string, CurrencyCode> = {
    IN: 'INR', US: 'USD', GB: 'GBP', AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', OM: 'OMR', BH: 'BHD',
    SG: 'SGD', AU: 'AUD', NZ: 'NZD', CA: 'CAD', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK',
    PL: 'PLN', CZ: 'CZK', TR: 'TRY', JP: 'JPY', CN: 'CNY', HK: 'HKD', KR: 'KRW', TH: 'THB',
    MY: 'MYR', ID: 'IDR', PH: 'PHP', VN: 'VND', NP: 'NPR', LK: 'LKR', BD: 'BDT', PK: 'PKR',
    ZA: 'ZAR', NG: 'NGN', KE: 'KES', EG: 'EGP', BR: 'BRL', MX: 'MXN', AR: 'ARS', CO: 'COP', CL: 'CLP',
  };
  const euro = ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'PT', 'IE', 'AT', 'FI', 'GR', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'CY', 'MT', 'HR'];
  if (euro.includes(r)) return 'EUR';
  return map[r] ?? DEFAULT_CURRENCY;
}

/**
 * Split an amount into n shares that add up exactly (in minor units).
 * 1000 / 3 → [333.34, 333.33, 333.33]
 */
export function splitEvenly(amount: number, n: number, code?: string | null): number[] {
  if (n <= 0) return [];
  const f = 10 ** getCurrency(code).decimals;
  const totalMinor = Math.round(amount * f);
  const base = Math.floor(totalMinor / n);
  let remainder = totalMinor - base * n;
  return Array.from({ length: n }, () => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return (base + extra) / f;
  });
}
