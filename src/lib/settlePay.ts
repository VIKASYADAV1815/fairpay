import { Linking } from 'react-native';
import { formatMoney } from '@/lib/currency';
import type { PaymentMethod } from '@/lib/payments';
import { isUpiRail, railMeta } from '@/lib/payments';
import { appPageUrl, inviteUrl, upiPageUrl } from '@/lib/links';

/** India UPI intent (works only for INR) */
export function buildUpiLink(opts: { pa: string; pn: string; am: number; tn?: string }) {
  const params = new URLSearchParams({ pa: opts.pa, pn: opts.pn, am: opts.am.toFixed(2), cu: 'INR' });
  if (opts.tn) params.set('tn', opts.tn.slice(0, 80));
  return `upi://pay?${params.toString()}`;
}

/**
 * Link that opens the payer's app with the amount filled in, or
 * undefined when the rail has no public link format.
 * For UPI the result is a tappable https page (when web base is set).
 */
export function buildPayLink(opts: {
  method?: PaymentMethod | null;
  payeeName: string;
  amount: number;
  currency?: string;
  note?: string;
}): string | undefined {
  const m = opts.method;
  if (!m?.handle) return undefined;
  const h = m.handle.trim();
  const amt = opts.amount.toFixed(2);
  const currency = (opts.currency ?? 'INR').toUpperCase();

  if (isUpiRail(m.rail)) {
    if (currency !== 'INR') return undefined;
    const upi = buildUpiLink({ pa: h, pn: opts.payeeName, am: opts.amount, tn: opts.note });
    return upiPageUrl(upi, { payee: opts.payeeName, amount: formatMoney(opts.amount, 'INR'), note: opts.note });
  }
  switch (m.rail) {
    case 'paypal': {
      const user = h.replace(/^https?:\/\//, '').replace(/^(www\.)?paypal\.me\//i, '').replace(/^@/, '').split(/[/?]/)[0];
      if (user.includes('@')) return undefined; // e-mail, no link format
      return `https://paypal.me/${encodeURIComponent(user)}/${amt}${currency}`;
    }
    case 'venmo':
      return `https://venmo.com/${encodeURIComponent(h.replace(/^@/, ''))}?txn=pay&amount=${amt}&note=${encodeURIComponent(opts.note ?? 'Fairpay')}`;
    case 'cashapp': {
      const tag = h.startsWith('$') ? h : `$${h}`;
      return `https://cash.app/${encodeURIComponent(tag)}/${amt}`;
    }
    case 'revolut': {
      const user = h.replace(/^https?:\/\//, '').replace(/^revolut\.me\//i, '').replace(/^@/, '').split(/[/?]/)[0];
      return `https://revolut.me/${encodeURIComponent(user)}?amount=${amt}&currency=${currency}`;
    }
    case 'monzo': {
      const user = h.replace(/^https?:\/\//, '').replace(/^monzo\.me\//i, '').split(/[/?]/)[0];
      return currency === 'GBP' ? `https://monzo.me/${encodeURIComponent(user)}/${amt}` : `https://monzo.me/${encodeURIComponent(user)}`;
    }
    case 'wise': {
      const tag = h.replace(/^@/, '');
      return `https://wise.com/pay/me/${encodeURIComponent(tag)}`;
    }
    default:
      return undefined; // Zelle, Pix, IBAN, bank… → handle is shown in the message
  }
}

function payLines(method: PaymentMethod | null | undefined, payLink?: string): string[] {
  const out: string[] = [];
  if (method?.handle) out.push(`${railMeta(method.rail).label}: ${method.handle}`);
  if (payLink) out.push(`👉 Pay now: ${payLink}`);
  return out;
}

/** Settle screen: one person pays another their full balance */
export function buildWhatsAppSettleMessage(opts: {
  debtorName: string;
  creditorName: string;
  amount: number;
  tripName: string;
  currency?: string;
  method?: PaymentMethod | null;
  payLink?: string;
}) {
  const money = formatMoney(opts.amount, opts.currency);
  return [
    `Hey ${opts.debtorName}! To settle *${opts.tripName}* please send *${money}* to ${opts.creditorName}.`,
    ...payLines(opts.method, opts.payLink),
    '— sent via Fairpay 💚',
  ].join('\n\n');
}

/**
 * One message for the group's WhatsApp chat after adding an expense:
 * who paid, everyone's share, how to pay, and a join link for friends
 * who aren't on Fairpay yet.
 */
export function buildExpenseGroupMessage(opts: {
  payerName: string;
  title: string;
  amount: number;
  currency: string;
  tripName: string;
  shares: { name: string; amount: number }[];
  payerMethod?: PaymentMethod | null;
  payLinkFor?: (amount: number) => string | undefined;
  inviteCode?: string;
}) {
  const lines = [
    `🧾 *${opts.title}* — ${formatMoney(opts.amount, opts.currency)} (${opts.tripName})`,
    `Paid by ${opts.payerName}`,
    '',
    ...opts.shares.map((s) => {
      const link = opts.payLinkFor?.(s.amount);
      return `• ${s.name}: ${formatMoney(s.amount, opts.currency)}${link ? `\n   ${link}` : ''}`;
    }),
  ];
  if (opts.payerMethod?.handle) {
    lines.push('', `Pay ${opts.payerName} → ${railMeta(opts.payerMethod.rail).label}: ${opts.payerMethod.handle}`);
  }
  if (opts.inviteCode) {
    lines.push('', `Track it on Fairpay: ${inviteUrl(opts.inviteCode)}`);
  }
  return lines.join('\n');
}

/** Personal reminder for one person who still owes on an expense */
export function buildPaymentReminderMessage(opts: {
  memberName: string;
  payerName: string;
  amount: number;
  expenseTitle: string;
  tripName: string;
  currency?: string;
  method?: PaymentMethod | null;
  payLink?: string;
  returnUrl?: string;
}) {
  const money = formatMoney(opts.amount, opts.currency);
  const bits = [
    `Hey ${opts.memberName}! 🔔 Friendly reminder: *${money}* for *${opts.expenseTitle}* (${opts.tripName}) → ${opts.payerName}`,
    ...payLines(opts.method, opts.payLink),
  ];
  if (opts.returnUrl) bits.push(`✅ Paid? Tap to tell ${opts.payerName}: ${opts.returnUrl}`);
  bits.push('— sent via Fairpay 💚');
  return bits.join('\n\n');
}

export async function openWhatsAppWithMessage(message: string, phoneDigits?: string) {
  const text = encodeURIComponent(message);
  const digits = phoneDigits?.replace(/\D/g, '');
  const url = digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
  await Linking.openURL(url);
}

export async function openPayLink(link: string) {
  await Linking.openURL(link);
}

/** WhatsApp reminder to one person (used for friends who aren't on the app) */
export async function sendPaymentReminder(opts: {
  member: { id: string; name: string; phone?: string; paymentMethods?: PaymentMethod[] };
  payer: { id: string; name: string; paymentMethods?: PaymentMethod[] };
  expense: { id: string; title: string; amount: number };
  splitAmount: number;
  tripId: string;
  tripName: string;
  currency?: string;
}) {
  const payerMethod = opts.payer.paymentMethods?.[0];
  const payLink = buildPayLink({
    method: payerMethod,
    payeeName: opts.payer.name,
    amount: opts.splitAmount,
    currency: opts.currency,
    note: `${opts.expense.title} - ${opts.tripName}`,
  });
  const returnUrl = appPageUrl(
    `payment-complete?tripId=${opts.tripId}&expenseId=${opts.expense.id}&memberId=${opts.member.id}`,
  );
  const message = buildPaymentReminderMessage({
    memberName: opts.member.name,
    payerName: opts.payer.name,
    amount: opts.splitAmount,
    expenseTitle: opts.expense.title,
    tripName: opts.tripName,
    currency: opts.currency,
    method: payerMethod,
    payLink,
    returnUrl,
  });
  await openWhatsAppWithMessage(message, opts.member.phone);
}

/** One reminder for the group chat listing everyone who still owes on an expense */
export function buildGroupReminderMessage(opts: {
  payerName: string;
  expenseTitle: string;
  tripName: string;
  currency?: string;
  unpaid: { name: string; amount: number }[];
  method?: PaymentMethod | null;
}) {
  return [
    `🔔 Reminder for *${opts.expenseTitle}* (${opts.tripName})`,
    ...opts.unpaid.map((u) => `• ${u.name}: ${formatMoney(u.amount, opts.currency)}`),
    opts.method?.handle ? `Pay ${opts.payerName} → ${railMeta(opts.method.rail).label}: ${opts.method.handle}` : `Pay ${opts.payerName}`,
    '— sent via Fairpay 💚',
  ].join('\n');
}
