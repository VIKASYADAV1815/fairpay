/**
 * Payment rails — country-aware handles for settle deep-links / share.
 * Fairpay does not move money; it stores preferred rails + builds messages.
 * Ideal for solo developers: 0 merchant fees, 0 backend gateways, 100% native deep links.
 */

export type PayRail =
  | 'upi'
  | 'phonepe'
  | 'gpay'
  | 'paytm'
  | 'paypal'
  | 'venmo'
  | 'cashapp'
  | 'pix'
  | 'wise'
  | 'revolut'
  | 'iban'
  | 'other';

export type PaymentMethod = {
  rail: PayRail;
  handle: string;
};

export const PAY_RAILS: {
  rail: PayRail;
  label: string;
  placeholder: string;
  hint: string;
  regions: string;
  brand: string;
}[] = [
  {
    rail: 'phonepe',
    label: 'PhonePe',
    placeholder: '9876543210@ybl',
    hint: 'India · PhonePe UPI ID or phone number',
    regions: 'IN',
    brand: 'phonepe',
  },
  {
    rail: 'gpay',
    label: 'Google Pay',
    placeholder: 'name@okhdfcbank or name@okaxis',
    hint: 'India & Global · Google Pay UPI ID',
    regions: 'IN',
    brand: 'gpay',
  },
  {
    rail: 'paytm',
    label: 'Paytm UPI',
    placeholder: '9876543210@paytm',
    hint: 'India · Paytm UPI ID or registered phone',
    regions: 'IN',
    brand: 'paytm',
  },
  {
    rail: 'upi',
    label: 'Any UPI',
    placeholder: 'username@okhdfcbank or 9876543210@upi',
    hint: 'India · BHIM, Cred, Navi or bank UPI',
    regions: 'IN',
    brand: 'upi',
  },
  {
    rail: 'venmo',
    label: 'Venmo',
    placeholder: '@username',
    hint: 'US · Venmo handle',
    regions: 'US',
    brand: 'venmo',
  },
  {
    rail: 'cashapp',
    label: 'Cash App',
    placeholder: '$cashtag',
    hint: 'US/UK · Cash App $cashtag',
    regions: 'US/UK',
    brand: 'cashapp',
  },
  {
    rail: 'revolut',
    label: 'Revolut',
    placeholder: 'revolut.me/username',
    hint: 'UK/Europe · Revolut tag or link',
    regions: 'GB/EU',
    brand: 'revolut',
  },
  {
    rail: 'paypal',
    label: 'PayPal',
    placeholder: 'paypal.me/username or email',
    hint: 'Global · paypal.me link or PayPal email',
    regions: 'Global',
    brand: 'paypal',
  },
  {
    rail: 'other',
    label: 'Bank Account',
    placeholder: 'A/C no, IFSC, IBAN or Card #',
    hint: 'Bank account, Card-to-card, or IBAN',
    regions: 'Global',
    brand: 'bank',
  },
];

/**
 * Returns payment rails sorted dynamically by country relevance.
 * E.g., for India: PhonePe, GPay, Paytm, UPI are first.
 * For US: Venmo, Cash App, PayPal are first.
 * For UK/Europe: Revolut, Cash App, Bank are first.
 */
export function getPaymentRailsForCountry(countryCode = 'IN'): typeof PAY_RAILS {
  const code = (countryCode || 'IN').toUpperCase().trim();

  // India
  if (code === 'IN' || code === '+91') {
    const order: PayRail[] = ['phonepe', 'gpay', 'paytm', 'upi', 'other', 'paypal'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // United States
  if (code === 'US' || code === '+1') {
    const order: PayRail[] = ['venmo', 'cashapp', 'paypal', 'other', 'gpay', 'phonepe'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // United Kingdom
  if (code === 'GB' || code === 'UK' || code === '+44') {
    const order: PayRail[] = ['revolut', 'cashapp', 'paypal', 'other', 'gpay'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // Europe (Germany, France, Spain, Italy, Netherlands, etc.)
  if (['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'PT', 'IE', 'CH', 'AT', '+49', '+33', '+34', '+39'].includes(code)) {
    const order: PayRail[] = ['revolut', 'paypal', 'other', 'gpay'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // Canada & Australia
  if (['CA', 'AU', '+61'].includes(code)) {
    const order: PayRail[] = ['paypal', 'other', 'gpay', 'venmo'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // Iran
  if (code === 'IR' || code === '+98') {
    const order: PayRail[] = ['other', 'paypal'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // Middle East & GCC (UAE, Saudi Arabia)
  if (['AE', 'SA', '+971', '+966'].includes(code)) {
    const order: PayRail[] = ['other', 'paypal', 'revolut', 'gpay'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // South & Southeast Asia (Nepal, Bangladesh, Pakistan, Sri Lanka, Indonesia, Philippines, Thailand, Vietnam)
  if (['NP', 'BD', 'PK', 'LK', 'ID', 'PH', 'TH', 'VN', '+977', '+880', '+92', '+94', '+62', '+63', '+66', '+84'].includes(code)) {
    const order: PayRail[] = ['other', 'gpay', 'paypal'];
    return [...PAY_RAILS].sort((a, b) => {
      const aIdx = order.indexOf(a.rail);
      const bIdx = order.indexOf(b.rail);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });
  }

  // Default global
  return PAY_RAILS;
}

export function railMeta(rail: PayRail) {
  return PAY_RAILS.find((r) => r.rail === rail) ?? PAY_RAILS[0];
}

export function primaryHandle(methods?: PaymentMethod[] | null): PaymentMethod | undefined {
  return methods?.find((m) => m.handle.trim().length > 0);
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
