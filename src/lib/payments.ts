/**
 * Payment rails — how a person likes to receive money.
 * Fairpay never moves money: it stores handles and builds pay links /
 * messages so friends can pay in the app they already use.
 */

export type PayRail =
  // India
  | 'upi' | 'phonepe' | 'gpay' | 'paytm'
  // North America
  | 'venmo' | 'cashapp' | 'zelle' | 'interac'
  // Europe / UK
  | 'revolut' | 'monzo' | 'wise' | 'bizum' | 'swish' | 'mobilepay' | 'twint' | 'iban'
  // Asia-Pacific
  | 'paynow' | 'duitnow' | 'promptpay' | 'gcash' | 'payid'
  // Latin America / Africa
  | 'pix' | 'mpesa'
  // Global
  | 'paypal' | 'other';

export type PaymentMethod = {
  rail: PayRail;
  handle: string;
};

export type RailMeta = {
  rail: PayRail;
  label: string;
  placeholder: string;
  hint: string;
  /** ISO country codes where this rail is common; [] = global */
  countries: string[];
  /** Logo key in PaymentBrandLogo (falls back to generic) */
  brand: string;
  /** true when we can build a link that opens the payer's app with the amount */
  deepLink: boolean;
};

export const PAY_RAILS: RailMeta[] = [
  { rail: 'upi', label: 'UPI', placeholder: 'name@okaxis', hint: 'India · any UPI ID (GPay, PhonePe, Paytm, BHIM…)', countries: ['IN'], brand: 'upi', deepLink: true },
  { rail: 'phonepe', label: 'PhonePe', placeholder: '9876543210@ybl', hint: 'India · PhonePe UPI ID', countries: ['IN'], brand: 'phonepe', deepLink: true },
  { rail: 'gpay', label: 'Google Pay', placeholder: 'name@okhdfcbank', hint: 'India · Google Pay UPI ID', countries: ['IN'], brand: 'gpay', deepLink: true },
  { rail: 'paytm', label: 'Paytm', placeholder: '9876543210@paytm', hint: 'India · Paytm UPI ID', countries: ['IN'], brand: 'paytm', deepLink: true },

  { rail: 'venmo', label: 'Venmo', placeholder: '@username', hint: 'US · Venmo username', countries: ['US'], brand: 'venmo', deepLink: true },
  { rail: 'cashapp', label: 'Cash App', placeholder: '$cashtag', hint: 'US/UK · Cash App $cashtag', countries: ['US', 'GB'], brand: 'cashapp', deepLink: true },
  { rail: 'zelle', label: 'Zelle', placeholder: 'email or phone', hint: 'US · email or phone linked to Zelle', countries: ['US'], brand: 'bank', deepLink: false },
  { rail: 'interac', label: 'Interac e-Transfer', placeholder: 'email or phone', hint: 'Canada · email or phone for e-Transfer', countries: ['CA'], brand: 'bank', deepLink: false },

  { rail: 'revolut', label: 'Revolut', placeholder: 'revolut.me/username', hint: 'UK/Europe · Revolut username or link', countries: ['GB', 'IE', 'FR', 'DE', 'ES', 'IT', 'NL', 'PL', 'PT', 'LT', 'RO'], brand: 'revolut', deepLink: true },
  { rail: 'monzo', label: 'Monzo', placeholder: 'monzo.me/username', hint: 'UK · Monzo.me link', countries: ['GB'], brand: 'bank', deepLink: true },
  { rail: 'wise', label: 'Wise', placeholder: '@wisetag', hint: 'Global · Wisetag', countries: [], brand: 'bank', deepLink: true },
  { rail: 'bizum', label: 'Bizum', placeholder: '+34 600 000 000', hint: 'Spain · phone number on Bizum', countries: ['ES'], brand: 'bank', deepLink: false },
  { rail: 'swish', label: 'Swish', placeholder: '070 123 45 67', hint: 'Sweden · Swish number', countries: ['SE'], brand: 'bank', deepLink: false },
  { rail: 'mobilepay', label: 'MobilePay', placeholder: '+45 12 34 56 78', hint: 'Denmark/Finland · MobilePay number', countries: ['DK', 'FI'], brand: 'bank', deepLink: false },
  { rail: 'twint', label: 'TWINT', placeholder: '+41 79 000 00 00', hint: 'Switzerland · TWINT phone number', countries: ['CH'], brand: 'bank', deepLink: false },
  { rail: 'iban', label: 'Bank (IBAN)', placeholder: 'DE89 3704 0044 0532 0130 00', hint: 'Europe · IBAN + name', countries: ['DE', 'FR', 'NL', 'BE', 'AT', 'IT', 'ES', 'PT', 'IE', 'FI', 'AE', 'SA'], brand: 'bank', deepLink: false },

  { rail: 'paynow', label: 'PayNow', placeholder: '+65 9123 4567', hint: 'Singapore · mobile or UEN', countries: ['SG'], brand: 'bank', deepLink: false },
  { rail: 'duitnow', label: 'DuitNow', placeholder: '+60 12 345 6789', hint: 'Malaysia · DuitNow ID', countries: ['MY'], brand: 'bank', deepLink: false },
  { rail: 'promptpay', label: 'PromptPay', placeholder: '081 234 5678', hint: 'Thailand · phone or ID', countries: ['TH'], brand: 'bank', deepLink: false },
  { rail: 'gcash', label: 'GCash', placeholder: '0917 123 4567', hint: 'Philippines · GCash number', countries: ['PH'], brand: 'bank', deepLink: false },
  { rail: 'payid', label: 'PayID', placeholder: 'email or phone', hint: 'Australia · PayID', countries: ['AU'], brand: 'bank', deepLink: false },

  { rail: 'pix', label: 'Pix', placeholder: 'email, phone or chave', hint: 'Brazil · chave Pix', countries: ['BR'], brand: 'bank', deepLink: false },
  { rail: 'mpesa', label: 'M-Pesa', placeholder: '0712 345 678', hint: 'Kenya · M-Pesa number', countries: ['KE', 'TZ'], brand: 'bank', deepLink: false },

  { rail: 'paypal', label: 'PayPal', placeholder: 'paypal.me/username', hint: 'Global · PayPal.me link or username', countries: [], brand: 'paypal', deepLink: true },
  { rail: 'other', label: 'Bank / other', placeholder: 'Account no. + IFSC / sort code / IBAN', hint: 'Anything else your friends can pay to', countries: [], brand: 'bank', deepLink: false },
];

const RAIL_BY_ID = new Map(PAY_RAILS.map((r) => [r.rail, r]));

/** Rails relevant to a country first, then global ones, then the rest */
export function getPaymentRailsForCountry(countryCode = 'IN'): RailMeta[] {
  const code = (countryCode || 'IN').toUpperCase().replace(/^\+/, '');
  const local = PAY_RAILS.filter((r) => r.countries.includes(code));
  const global = PAY_RAILS.filter((r) => r.countries.length === 0);
  const rest = PAY_RAILS.filter((r) => r.countries.length > 0 && !r.countries.includes(code));
  // India: show one generic UPI first, apps after
  return [...local, ...global, ...rest];
}

export function railMeta(rail: PayRail | string): RailMeta {
  return RAIL_BY_ID.get(rail as PayRail) ?? RAIL_BY_ID.get('other')!;
}

export function isUpiRail(rail?: PayRail | string | null) {
  return rail === 'upi' || rail === 'phonepe' || rail === 'gpay' || rail === 'paytm';
}

export function primaryHandle(methods?: PaymentMethod[] | null): PaymentMethod | undefined {
  return methods?.find((m) => m?.handle?.trim().length > 0);
}

export function formatPayLabel(m?: PaymentMethod | null): string {
  if (!m?.handle) return 'No pay method';
  return `${railMeta(m.rail).label} · ${m.handle}`;
}

/** Legacy: treat bare UPI string as a payment method */
export function fromLegacyUpi(upiId?: string): PaymentMethod[] {
  if (!upiId?.trim()) return [];
  return [{ rail: 'upi', handle: upiId.trim() }];
}

export function settleHint(m?: PaymentMethod | null): string {
  if (!m?.handle) return 'Add a pay method on profile / people for auto-fill';
  return formatPayLabel(m);
}

/** Light validation so typos are caught before friends try to pay */
export function validateHandle(rail: PayRail, handle: string): string | null {
  const h = handle.trim();
  if (!h) return 'Enter your ID';
  if (isUpiRail(rail) && !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,64}$/.test(h)) {
    return 'UPI IDs look like name@bank';
  }
  if (rail === 'cashapp' && !/^\$?[a-zA-Z][a-zA-Z0-9]{0,19}$/.test(h)) return 'Cashtags look like $name';
  if (rail === 'venmo' && !/^@?[a-zA-Z0-9_-]{5,30}$/.test(h)) return 'Venmo usernames look like @name';
  return null;
}
